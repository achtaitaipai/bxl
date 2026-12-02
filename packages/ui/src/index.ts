export { AvatarView } from '#components/avatar-view';
export type { AvatarViewProps } from '#components/avatar-view';

export { Badge, badgeVariants } from '#components/badge';
export type { BadgeProps } from '#components/badge';

export { BarChart } from '#components/bar-chart';
export type { BarChartProps } from '#components/bar-chart';

export { BarList } from '#components/bar-list';
export type { BarListProps } from '#components/bar-list';

export { Button, buttonVariants } from '#components/button';
export type { ButtonProps } from '#components/button';

export { Card } from '#components/card';
export type { CardProps } from '#components/card';

export { Combobox, comboboxVariants } from '#components/combobox';
export type { ComboboxItem, ComboboxProps } from '#components/combobox';

export { ConfirmButton } from '#components/confirm-button';
export type { ConfirmButtonProps } from '#components/confirm-button';

export { ConfirmDialog } from '#components/confirm-dialog';
export type { ConfirmDialogProps } from '#components/confirm-dialog';

export {
  Dialog,
  DialogBackdrop,
  DialogCloseTrigger,
  DialogContent,
  DialogDescription,
  DialogPortal,
  DialogPositioner,
  DialogTitle,
  DialogTrigger,
} from '#components/dialog';

export {
  DialogShell,
  dialogShellVariants,
  drawerShellVariants,
} from '#components/dialog-shell';
export type { DialogShellProps } from '#components/dialog-shell';

export { DiceButton } from '#components/dice-button';
export type { DiceButtonProps } from '#components/dice-button';

export { ErrorText, errorTextVariants } from '#components/error-text';
export type { ErrorTextProps } from '#components/error-text';

export { Field, FieldAction } from '#components/field';
export type { FieldActionProps, FieldProps } from '#components/field';

export {
  BanIcon,
  BellIcon,
  CategoryIcon,
  ChevronDownIcon,
  CloseIcon,
  DiceIcon,
  DownloadIcon,
  FilterIcon,
  FlagIcon,
  GridIcon,
  HeartIcon,
  LinkIcon,
  MoreIcon,
  PencilIcon,
  RemixIcon,
  SearchIcon,
  ShareIcon,
  SidebarIcon,
  SignatureIcon,
  SortIcon,
  TrashIcon,
} from '#components/icons';
export type { DieFace, IconProps } from '#components/icons';

export { Input, inputVariants } from '#components/input';
export type { InputProps } from '#components/input';

export {
  Menu,
  MenuContent,
  MenuIndicator,
  MenuItem,
  MenuItemIndicator,
  MenuItemText,
  MenuPortal,
  MenuPositioner,
  MenuRadioItem,
  MenuRadioItemGroup,
  MenuSeparator,
  MenuTrigger,
  MenuTriggerItem,
  menuContentVariants,
  menuItemVariants,
} from '#components/menu';

export { MessageScreen } from '#components/message-screen';
export type { MessageScreenProps } from '#components/message-screen';

export { PixelEditor, pixelEditorVariants } from '#components/pixel-editor';
export type { PixelEditorProps } from '#components/pixel-editor';
// The sprite format, for the consumers that only ever *render* one.
export {
  colorAt,
  colorUsage,
  createEmptySprite,
  normalizeSprite,
  PIXEL_COLOR_NAMES,
  PIXEL_COUNT,
  PIXEL_GRID_SIZE,
  PIXEL_PALETTE,
  TRANSPARENT_CHAR,
  TRANSPARENT_INDEX,
} from '#components/pixel-editor/palette';
export type { ColorUsage, Sprite } from '#components/pixel-editor/palette';
// A drawing nobody made — the avatar a profile wears until its owner picks a
// sprite. The editor's own « draw at random » button reaches for the unseeded half.
export { spriteFromSeed } from '#components/pixel-editor/random-sprite';

export {
  Popover,
  PopoverAnchor,
  PopoverCloseTrigger,
  PopoverContent,
  PopoverDescription,
  PopoverIndicator,
  PopoverPositioner,
  PopoverTitle,
  PopoverTrigger,
} from '#components/popover';

export { Select, selectVariants } from '#components/select';
export type { SelectProps } from '#components/select';

export {
  SentenceDot,
  SentenceText,
  SentenceTrigger,
} from '#components/sentence';
export type {
  SentenceTextProps,
  SentenceTriggerProps,
} from '#components/sentence';

export { SpriteView } from '#components/sprite-view';
export type { SpriteViewProps } from '#components/sprite-view';
// The same drawing as a file, for the one screen that offers it.
export { spritePngBlob } from '#components/sprite-view/png';

export { Textarea, textareaVariants } from '#components/textarea';
export type { TextareaProps } from '#components/textarea';

export { Tooltip, tooltipVariants } from '#components/tooltip';
export type { TooltipProps } from '#components/tooltip';

export { UnderlineTab, underlineTabVariants } from '#components/underline-tab';
export type { UnderlineTabProps } from '#components/underline-tab';

export { cn, cx, tv, type VariantProps } from '#lib/tv';
export { useStoredFlag } from '#lib/use-stored-flag';
