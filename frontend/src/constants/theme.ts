/**
 * FeathrTech PMS - Global White & Black Theme Tokens
 * Prioritizes high performance, smoothness, spacious layout, and crisp contrast.
 */

export const colors = {
    // Canvas & Surfaces
    background: '#FFFFFF',
    surface: '#FFFFFF',
    surfaceSubtle: '#F9FAFB',
    surfaceMuted: '#F4F4F5',
    surfaceHover: '#F1F3F5',
    
    // Borders & Dividers
    border: '#E4E4E7',
    borderSubtle: '#F4F4F5',
    borderDark: '#18181B',
    borderFocus: '#09090B',

    // Typography
    textPrimary: '#09090B',
    textSecondary: '#52525B',
    textMuted: '#71717A',
    textSubtle: '#A1A1AA',
    textInverted: '#FFFFFF',

    // Brand & Controls (Strict Black & White Minimalist)
    primary: '#09090B',
    primaryHover: '#27272A',
    primaryText: '#FFFFFF',

    secondary: '#FFFFFF',
    secondaryBorder: '#E4E4E7',
    secondaryText: '#09090B',

    // Status & Badges (Monochrome high-contrast with subtle semantic accents)
    badgeDarkBg: '#18181B',
    badgeDarkText: '#FFFFFF',
    badgeLightBg: '#F4F4F5',
    badgeLightText: '#18181B',
    badgeBorder: '#E4E4E7',

    // Subtle Semantics for safety/alert states
    danger: '#18181B',
    dangerBg: '#FEE2E2',
    dangerText: '#991B1B',
    dangerBorder: '#FCA5A5',

    warningBg: '#FEF3C7',
    warningText: '#92400E',
    warningBorder: '#FCD34D',

    successBg: '#DCFCE7',
    successText: '#166534',
    successBorder: '#86EFAC',
};

export const spacing = {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    xxl: 24,
    xxxl: 32,
};

export const typography = {
    fontSizes: {
        xs: 10,
        sm: 12,
        md: 14,
        lg: 16,
        xl: 18,
        xxl: 22,
        title: 26,
    },
    fontWeights: {
        regular: '400' as const,
        medium: '500' as const,
        semibold: '600' as const,
        bold: '700' as const,
        black: '800' as const,
    },
};

