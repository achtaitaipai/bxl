# /// script
# requires-python = ">=3.12"
# dependencies = [
#   "huggingface-hub",
#   "numpy",
#   "onnx",
#   "onnx-ir",
#   "onnxruntime",
#   "torch",
#   "transformers>=5",
#   "wordfreq==3.1.1",
# ]
# ///
"""Writes the folder apps/search reads its model from.

    uv run apps/search/scripts/export_model.py data/search-model

Run once, on a developer's machine: it downloads 1.5 GB from Hugging Face, wants
several GB of memory, and takes a few minutes. What comes out is about 390 MB and
is what a deployment copies up; see the README beside this app.

Change anything here that changes a vector, and VERSION has to change with it:
it is stored with every drawing, and is what tells the server to read them again.
"""

import json
import re
import struct
import sys
import tempfile
import unicodedata
from pathlib import Path

import numpy as np
import onnx
import torch
from huggingface_hub import snapshot_download
from onnxruntime.quantization.matmul_nbits_quantizer import MatMulNBitsQuantizer
from transformers import AutoModel, AutoTokenizer
from wordfreq import top_n_list

MODEL = "google/siglip2-base-patch16-224"
REVISION = "75de2d55ec2d0b4efc50b3e9ad70dba96a7b2fa2"
VERSION = "siglip2-base-patch16-224/2"

TOKENS = 64
DIMENSIONS = 768
PICTURE = 224

# The most used words of the two languages the gallery is titled in.
WORDS_PER_LANGUAGE = 20_000
# One dictionary word in so many is what a drawing's scores are measured against.
CALIBRATION_STEP = 17


class Text(torch.nn.Module):
    """The text half, without the table of tokens it opens on."""

    def __init__(self, model):
        super().__init__()
        self.text = model.text_model

    def forward(self, embedded):
        positions = self.text.embeddings.position_embedding.weight[:TOKENS][None]
        hidden = self.text.encoder(
            inputs_embeds=embedded + positions, attention_mask=None
        ).last_hidden_state
        return self.text.head(self.text.final_layer_norm(hidden)[:, -1])


class Image(torch.nn.Module):
    def __init__(self, model):
        super().__init__()
        self.vision = model.vision_model

    def forward(self, picture):
        return self.vision(pixel_values=picture).pooler_output


def export(module, example, name, target):
    """To ONNX, then to eight bits: a quarter of the size, for the same answers."""
    with tempfile.TemporaryDirectory() as folder:
        full = Path(folder) / "full.onnx"
        torch.onnx.export(
            module.eval(),
            (example,),
            full,
            input_names=[name],
            output_names=["v"],
            dynamo=False,
            opset_version=17,
        )
        # Weights in blocks of 128, and what they are multiplied with scaled row by
        # row (accuracy level 4). The usual `quantize_dynamic` scales a whole layer
        # at once, and loses too much here: on the droplet's processor, six of the
        # fifteen best answers were the ones the full model gives, against
        # fourteen this way. It looked fine on a Mac, whose own routines work row
        # by row whatever they are told — so measure a change to this over there.
        quantizer = MatMulNBitsQuantizer(
            onnx.load(full),
            bits=8,
            block_size=128,
            is_symmetric=False,
            accuracy_level=4,
        )
        quantizer.process()
        quantizer.model.save_model_to_file(str(target), False)


def fold(word):
    """`fold` in @repo/contract/slug, in Python."""
    word = word.replace("œ", "oe").replace("æ", "ae")
    word = unicodedata.normalize("NFD", word).encode("ascii", "ignore").decode()
    return re.sub("[^a-z0-9]+", "-", word.lower()).strip("-")


def dictionary():
    """Both languages interleaved, most frequent first, one entry per folded key."""
    words = {}
    languages = [top_n_list(name, WORDS_PER_LANGUAGE) for name in ("fr", "en")]
    for pair in zip(*languages):
        for word in pair:
            key = fold(word)
            if len(key) > 1 and not key.replace("-", "").isdigit():
                words.setdefault(key, word)
    return list(words), list(words.values())


@torch.no_grad()
def main(target):
    target.mkdir(parents=True, exist_ok=True)
    source = snapshot_download(
        MODEL,
        revision=REVISION,
        allow_patterns=["*.json", "*.safetensors", "*.model"],
    )
    model = AutoModel.from_pretrained(source, attn_implementation="eager").eval()

    # The table of tokens, one byte per number and one scale per row.
    table = model.text_model.embeddings.token_embedding.weight.numpy()
    scales = np.abs(table).max(1, keepdims=True) / 127
    scales[scales == 0] = 1
    np.round(table / scales).astype(np.int8).tofile(target / "tokens.bin")
    scales.astype(np.float32).tofile(target / "token-scales.bin")

    export(Text(model), torch.zeros(1, TOKENS, DIMENSIONS), "e", target / "text.onnx")
    export(
        Image(model),
        torch.zeros(1, 3, PICTURE, PICTURE),
        "p",
        target / "image.onnx",
    )

    # The vocabulary, sorted by its bytes: a count, offsets, ids, then the pieces.
    tokenizer = json.loads((Path(source) / "tokenizer.json").read_text())
    pieces = sorted((k.encode(), v) for k, v in tokenizer["model"]["vocab"].items())
    offsets = np.cumsum([0] + [len(piece) for piece, _ in pieces])
    (target / "vocabulary.bin").write_bytes(
        struct.pack("<I", len(pieces))
        + offsets.astype(np.uint32).tobytes()
        + np.array([token for _, token in pieces], np.uint32).tobytes()
        + b"".join(piece for piece, _ in pieces)
    )

    keys, words = dictionary()
    (target / "words.json").write_text(
        json.dumps({"keys": keys, "words": words}, ensure_ascii=False)
    )

    encode = AutoTokenizer.from_pretrained(source)
    sample = [word.lower() for word in words[::CALIBRATION_STEP]]
    vectors = []
    for start in range(0, len(sample), 128):
        batch = encode(
            sample[start : start + 128],
            padding="max_length",
            max_length=TOKENS,
            truncation=True,
            return_tensors="pt",
        )
        out = model.get_text_features(input_ids=batch["input_ids"])
        vectors.append((out if torch.is_tensor(out) else out.pooler_output).numpy())
    vectors = np.concatenate(vectors)
    vectors /= np.linalg.norm(vectors, axis=1, keepdims=True)
    vectors.astype(np.float32).tofile(target / "calibration.bin")

    # Last: its presence is what tells the service the folder is complete.
    (target / "model.json").write_text(json.dumps({"version": VERSION}) + "\n")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
