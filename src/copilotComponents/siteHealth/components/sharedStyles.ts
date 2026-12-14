import { tokens, type GriffelStyle } from '@fluentui/react-components';

/*
 * Style fragments shared by every list in the component (portfolio rows,
 * issues, score breakdown, evidence files), so they read as one surface.
 * Spread them into a component's makeStyles; change them here, not per list.
 */

/** Rows separated by hairlines on one surface, instead of a stack of bordered boxes. */
export const dividedList: GriffelStyle = {
  display: 'flex',
  flexDirection: 'column',
  margin: 0,
  padding: 0,
  listStyleType: 'none',
  '& > * + *': { borderTop: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke3}` }
};

/**
 * One row. The negative inline margin lets the hover background reach the
 * surface edge while the row's text stays aligned with the headings above.
 */
export const row: GriffelStyle = {
  position: 'relative',
  display: 'flex',
  alignItems: 'center',
  gap: tokens.spacingHorizontalM,
  minWidth: 0,
  padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalS}`,
  marginInline: `calc(-1 * ${tokens.spacingHorizontalS})`,
  borderRadius: tokens.borderRadiusMedium,
  transitionProperty: 'background-color',
  transitionDuration: tokens.durationFaster,
  ':hover': { backgroundColor: tokens.colorSubtleBackgroundHover },
  '@media (prefers-reduced-motion: reduce)': { transitionDuration: '0s' },
  // On touch screens the actions drop to their own line under the text.
  '@media (hover: none)': { flexWrap: 'wrap' }
};

/** Text column of a row: takes the free width and lets its lines truncate. */
export const rowText: GriffelStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: tokens.spacingVerticalXXS,
  minWidth: 0,
  // Basis 0: when the row wraps (touch), the text stays beside the icon instead of taking a line.
  flexBasis: 0,
  flexGrow: 1
};

/** Title button that stretches its click target over the whole row (`::after`). */
export const rowTitle: GriffelStyle = {
  alignSelf: 'flex-start',
  maxWidth: '100%',
  padding: 0,
  border: 'none',
  backgroundColor: 'transparent',
  cursor: 'pointer',
  textAlign: 'start',
  fontFamily: tokens.fontFamilyBase,
  color: tokens.colorNeutralForeground1,
  fontSize: tokens.fontSizeBase300,
  lineHeight: tokens.lineHeightBase300,
  fontWeight: tokens.fontWeightSemibold,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  outlineStyle: 'none',
  ':hover': { textDecorationLine: 'underline', textUnderlineOffset: '2px' },
  '::after': { content: '""', position: 'absolute', inset: 0, borderRadius: tokens.borderRadiusMedium },
  ':focus-visible::after': { outline: `${tokens.strokeWidthThick} solid ${tokens.colorStrokeFocus2}`, outlineOffset: `calc(-1 * ${tokens.strokeWidthThick})` }
};

/** Secondary line: small, muted, one line. */
export const rowMeta: GriffelStyle = {
  color: tokens.colorNeutralForeground3,
  fontSize: tokens.fontSizeBase200,
  lineHeight: tokens.lineHeightBase200,
  fontVariantNumeric: 'tabular-nums',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap'
};

/** Wrapping variant of rowMeta, for sentences that must be read in full. */
export const rowDescription: GriffelStyle = {
  color: tokens.colorNeutralForeground2,
  fontSize: tokens.fontSizeBase200,
  lineHeight: tokens.lineHeightBase200,
  textWrap: 'pretty'
} as GriffelStyle;

/** The `·` between metadata parts. */
export const metaSeparator: GriffelStyle = {
  color: tokens.colorNeutralForeground4,
  marginInline: tokens.spacingHorizontalXS
};

/**
 * Hover toolbar over the row's right edge; it takes no width from the text.
 * Shown on hover or keyboard focus, always on touch screens.
 * Sits above the stretched title link so its buttons stay clickable.
 */
export const rowActions: GriffelStyle = {
  position: 'absolute',
  zIndex: 1,
  top: '50%',
  right: tokens.spacingHorizontalS,
  transform: 'translateY(-50%)',
  display: 'flex',
  alignItems: 'center',
  gap: tokens.spacingHorizontalXXS,
  padding: tokens.spacingHorizontalXXS,
  borderRadius: tokens.borderRadiusMedium,
  backgroundColor: tokens.colorNeutralBackground1,
  border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
  boxShadow: tokens.shadow2,
  opacity: 0,
  pointerEvents: 'none',
  transitionProperty: 'opacity',
  transitionDuration: tokens.durationFaster,
  '@media (prefers-reduced-motion: reduce)': { transitionDuration: '0s' },
  // No hover on touch screens: the actions sit in the flow, always visible.
  '@media (hover: none)': {
    position: 'static',
    flexBasis: '100%',
    flexWrap: 'wrap',
    transform: 'none',
    opacity: 1,
    pointerEvents: 'auto',
    border: 'none',
    boxShadow: 'none',
    padding: 0,
    backgroundColor: 'transparent'
  }
};

/**
 * Plain (non-Griffel) class put on every rowActions element, so a row can
 * target it: Griffel's atomic class names can't be referenced from another rule.
 */
export const ROW_ACTIONS_CLASS: string = 'site-health-row-actions';

/** Put on the row: reveals its actions on hover and keyboard focus. */
export const rowRevealsActions: GriffelStyle = {
  [`:hover .${ROW_ACTIONS_CLASS}`]: { opacity: 1, pointerEvents: 'auto' },
  [`:focus-within .${ROW_ACTIONS_CLASS}`]: { opacity: 1, pointerEvents: 'auto' }
};

/** A count next to a label: muted digits of equal width, no bubble. */
export const count: GriffelStyle = {
  color: tokens.colorNeutralForeground3,
  fontSize: tokens.fontSizeBase200,
  fontWeight: tokens.fontWeightRegular,
  fontVariantNumeric: 'tabular-nums'
};

/** Small muted section label, no capitals. */
export const sectionLabel: GriffelStyle = {
  color: tokens.colorNeutralForeground3,
  fontSize: tokens.fontSizeBase200,
  lineHeight: tokens.lineHeightBase200,
  fontWeight: tokens.fontWeightSemibold
};

/** Filter chip: outline, rounded corners; selected is tinted, never solid. */
export const chip: GriffelStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: tokens.spacingHorizontalXS,
  minHeight: '24px',
  padding: `0 ${tokens.spacingHorizontalS}`,
  borderRadius: tokens.borderRadiusMedium,
  border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
  backgroundColor: tokens.colorNeutralBackground1,
  color: tokens.colorNeutralForeground2,
  fontFamily: tokens.fontFamilyBase,
  fontSize: tokens.fontSizeBase200,
  lineHeight: tokens.lineHeightBase200,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  transitionProperty: 'background-color, border-color, color',
  transitionDuration: tokens.durationFaster,
  ':hover': { backgroundColor: tokens.colorSubtleBackgroundHover, border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1Hover}` },
  ':focus-visible': { outline: `${tokens.strokeWidthThick} solid ${tokens.colorStrokeFocus2}`, outlineOffset: tokens.strokeWidthThin },
  '@media (prefers-reduced-motion: reduce)': { transitionDuration: '0s' }
};

export const chipSelected: GriffelStyle = {
  backgroundColor: tokens.colorBrandBackground2,
  color: tokens.colorBrandForeground2,
  border: `${tokens.strokeWidthThin} solid ${tokens.colorBrandStroke2}`,
  ':hover': { backgroundColor: tokens.colorBrandBackground2Hover, border: `${tokens.strokeWidthThin} solid ${tokens.colorBrandStroke2Hover}` }
};

/** Segmented control: a neutral track with the active segment raised. */
export const segmentedTrack: GriffelStyle = {
  display: 'inline-flex',
  gap: tokens.spacingHorizontalXXS,
  padding: tokens.spacingHorizontalXXS,
  borderRadius: tokens.borderRadiusMedium,
  backgroundColor: tokens.colorNeutralBackground3
};

export const segment: GriffelStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  minWidth: '28px',
  minHeight: '24px',
  padding: 0,
  border: 'none',
  borderRadius: tokens.borderRadiusSmall,
  backgroundColor: 'transparent',
  color: tokens.colorNeutralForeground3,
  cursor: 'pointer',
  transitionProperty: 'background-color, color',
  transitionDuration: tokens.durationFaster,
  ':hover': { color: tokens.colorNeutralForeground1 },
  ':focus-visible': { outline: `${tokens.strokeWidthThick} solid ${tokens.colorStrokeFocus2}` },
  '@media (prefers-reduced-motion: reduce)': { transitionDuration: '0s' }
};

export const segmentSelected: GriffelStyle = {
  backgroundColor: tokens.colorNeutralBackground1,
  color: tokens.colorNeutralForeground1,
  boxShadow: tokens.shadow2
};

/** Previous results stay on screen, dimmed, while a re-scan runs. */
export const refreshing: GriffelStyle = {
  opacity: 0.5,
  pointerEvents: 'none',
  transitionProperty: 'opacity',
  transitionDuration: tokens.durationNormal,
  '@media (prefers-reduced-motion: reduce)': { transitionDuration: '0s' }
};

/** Hidden from sight, read by screen readers (live regions). */
export const visuallyHidden: GriffelStyle = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  margin: '-1px',
  padding: 0,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
  border: 'none'
};
