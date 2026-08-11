export type VariantAxis = {
  name: string;
  values: string[];
  /**
   * `tailwind-variants` types an axis keyed by `true`/`false` as a boolean prop
   * rather than a union of strings — `invalid` on `Input` and `Select`. Quoting
   * its value anywhere is a type error, and it has no default to speak of:
   * absent already means off.
   */
  boolean: boolean;
  /** `tailwind-variants` wants one value per axis in `defaultVariants`. */
  first: string;
};

const BOOLEAN_VALUES = new Set(['true', 'false']);

const AXIS_NAME = /^[a-z][a-zA-Z0-9]*$/;
const AXIS_VALUE = /^[a-z0-9][a-zA-Z0-9-]*$/;

/**
 * Props the DOM already defines under these names. A variant that shadows one
 * has to be dropped from the element props, the way `input.tsx` does for
 * `size` — otherwise the two types collide.
 */
const NATIVE_PROPS = new Set(['color', 'height', 'size', 'width']);

/**
 * Parses `variant=solid|outline,size=sm|md|lg`.
 *
 * One string rather than one prompt per axis: it has to survive a single
 * `--args` slot so an agent can call the generator without a TTY.
 */
export function parseVariantSpec(spec: string): VariantAxis[] {
  const trimmed = spec.trim();
  if (!trimmed) return [];

  const axes = trimmed.split(',').map((part) => {
    const [name = '', rawValues = ''] = part.split('=');

    if (!AXIS_NAME.test(name.trim())) {
      throw new Error(
        `"${part}" is not a variant axis — expected \`name=value|value\`, with a camelCase name.`,
      );
    }

    const values = rawValues
      .split('|')
      .map((value) => value.trim())
      .filter(Boolean);

    if (values.length === 0) {
      throw new Error(`Axis "${name.trim()}" has no value.`);
    }

    const invalid = values.find((value) => !AXIS_VALUE.test(value));
    if (invalid) {
      throw new Error(
        `"${invalid}" is not a usable variant value — letters, digits and dashes only.`,
      );
    }

    return {
      name: name.trim(),
      values,
      boolean: values.every((value) => BOOLEAN_VALUES.has(value)),
      first: values[0]!,
    };
  });

  const duplicate = axes.find(
    (axis, index) =>
      axes.findIndex((other) => other.name === axis.name) < index,
  );
  if (duplicate) {
    throw new Error(`Axis "${duplicate.name}" is declared twice.`);
  }

  return axes;
}

/** The axes whose name has to be `Omit`ed from the element props. */
export function shadowedNativeProps(axes: VariantAxis[]): string[] {
  return axes
    .filter((axis) => NATIVE_PROPS.has(axis.name))
    .map((axis) => axis.name);
}
