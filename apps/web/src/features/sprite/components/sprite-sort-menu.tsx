import {
  Menu,
  MenuContent,
  MenuItem,
  MenuItemIndicator,
  MenuItemText,
  MenuPortal,
  MenuPositioner,
  MenuRadioItem,
  MenuRadioItemGroup,
  MenuSeparator,
  MenuTrigger,
} from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import { SPRITE_SORTS, type SpriteSort } from '@repo/contract/sprite';

import { MENU_CONTENT_CLASS, MENU_ITEM_CLASS } from '#/features/sprite/menu';
import { SORT_KEYS } from '#/features/sprite/constants';
import { SegmentTrigger } from '#/features/sprite/components/feed-segment';

type SpriteSortMenuProps = {
  /** What the address says the feed is ordered by. */
  value: SpriteSort;
  /** …and how it is told otherwise. */
  onChange: (sort: SpriteSort) => void;
  /** Another shuffle of « au hasard », the one already showing being fine too. */
  onReshuffle: () => void;
};

/**
 * The last segment of the feed's line: what the wall is ordered by, and the four
 * orders it could be.
 *
 * The segment prints the ordering in force rather than the word « tri », because
 * the line is a sentence about where the reader is — « 248 sprites · Toutes
 * catégories · Récents » — and a sentence that named its own fields would be a
 * form. The word is carried off screen instead, ahead of the ordering rather
 * than in place of it, so what the segment is about is never only a matter of
 * reading the four values and inferring it — see `SegmentTrigger`.
 *
 * « Retirer au hasard » lives at the foot of this menu and only while « au
 * hasard » is the sort. It used to be a button that appeared in the bar beside
 * the select and vanished again, which is a good part of what made that bar
 * restless: a control that comes and goes moves everything next to it. Here it
 * appears inside something already open, where nothing else moves.
 */
export function SpriteSortMenu({
  value,
  onChange,
  onReshuffle,
}: SpriteSortMenuProps) {
  const { t } = useTranslations();

  return (
    <Menu
      positioning={{ placement: 'bottom-start', gutter: 8 }}
      onSelect={({ value: picked }) => {
        if (picked === 'reshuffle') onReshuffle();
      }}
    >
      <MenuTrigger asChild>
        <SegmentTrigger label={t('home.sortLabel')}>
          {t(SORT_KEYS[value])}
        </SegmentTrigger>
      </MenuTrigger>
      <MenuPortal>
        <MenuPositioner>
          <MenuContent
            className={MENU_CONTENT_CLASS}
            aria-label={t('home.sortLabel')}
          >
            <MenuRadioItemGroup
              value={value}
              onValueChange={({ value: picked }) => {
                // Narrowed rather than cast: the group holds these four and no
                // others, and reading it back out of the contract's own tuple is
                // what says so to the type-checker.
                const next = SPRITE_SORTS.find((sort) => sort === picked);

                if (next) onChange(next);
              }}
            >
              {SPRITE_SORTS.map((sort) => (
                <MenuRadioItem
                  key={sort}
                  value={sort}
                  className={MENU_ITEM_CLASS}
                >
                  <MenuItemText>{t(SORT_KEYS[sort])}</MenuItemText>
                  <MenuItemIndicator className="ml-auto pl-3">
                    <span aria-hidden className="block size-1.5 bg-current" />
                  </MenuItemIndicator>
                </MenuRadioItem>
              ))}
            </MenuRadioItemGroup>

            {/* Only under the sort that reads a shuffle. A plain item rather
                than a fifth radio: it is something to do, not one more way to
                be — picking it leaves « au hasard » exactly where it is. */}
            {value === 'random' && (
              <>
                <MenuSeparator className="my-1 border-t border-border" />
                <MenuItem value="reshuffle" className={MENU_ITEM_CLASS}>
                  {t('home.reshuffle')}
                </MenuItem>
              </>
            )}
          </MenuContent>
        </MenuPositioner>
      </MenuPortal>
    </Menu>
  );
}
