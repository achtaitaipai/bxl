import type { ReactNode } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { t } from '@repo/i18n';
import { useTranslations } from '@repo/i18n/react';
import { SPRITE_LICENSE_URL } from '@repo/contract/sprite';

import { pageTitle } from '#/utils/document-title';

/**
 * Where the code lives. Here rather than in `@repo/contract`: the server never
 * needs it and no input is validated against it — this page is its one reader.
 */
const SOURCE_URL = 'https://github.com/achtaitaipai/bxl';

export const Route = createFileRoute('/terms')({
  head: () => ({ meta: pageTitle(t('terms.title')) }),
  component: Terms,
});

/**
 * The terms, at an address the consent notices can link to.
 *
 * A page rather than a modal or a paragraph under a form: it is what two very
 * different gestures — creating an account, publishing a drawing — both point
 * at, and neither of them should have to carry the whole text. Outside
 * `_authenticated`, because the visitor most likely to read it is the one who
 * has not signed up yet.
 *
 * What it says about the licence is the same rule `@repo/api` enforces: the
 * server stamps `SPRITE_LICENSE` on the row at publication, and this is where
 * that stamp is written out in words.
 */
function Terms() {
  const { t } = useTranslations();

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-10">
      <h1 className="text-3xl font-bold">{t('terms.title')}</h1>
      <p className="mt-4 text-muted-foreground">{t('terms.intro')}</p>

      <Section title={t('terms.license.title')}>
        <p>{t('terms.license.body')}</p>
        <p>{t('terms.license.irrevocable')}</p>
        {/* The deed itself, which this page paraphrases and does not replace.
            Creative Commons serves it in the reader's own language, so there is
            no locale to pass. */}
        <p>
          <a
            href={SPRITE_LICENSE_URL}
            target="_blank"
            rel="noreferrer"
            className="text-foreground underline"
          >
            {t('terms.license.link')}
          </a>
        </p>
      </Section>

      <Section title={t('terms.conduct.title')}>
        <p>{t('terms.conduct.body')}</p>
      </Section>

      <Section title={t('terms.account.title')}>
        <p>{t('terms.account.body')}</p>
      </Section>

      <Section title={t('terms.moderation.title')}>
        <p>{t('terms.moderation.body')}</p>
      </Section>

      <Section title={t('terms.source.title')}>
        <p>{t('terms.source.body')}</p>
        <p>
          <a
            href={SOURCE_URL}
            target="_blank"
            rel="noreferrer"
            className="text-foreground underline"
          >
            {t('terms.source.link')}
          </a>
        </p>
      </Section>
    </main>
  );
}

/** One clause: a heading, and the paragraphs under it. */
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-10 border-t border-foreground pt-6">
      <h2 className="text-xl font-bold">{title}</h2>
      <div className="mt-3 flex flex-col gap-3 text-muted-foreground">
        {children}
      </div>
    </section>
  );
}
