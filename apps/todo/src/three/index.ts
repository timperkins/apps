import { neon } from './themes/neon';
import { paper } from './themes/paper';
import { sky } from './themes/sky';
import { toy } from './themes/toy';
import type { Theme } from './types';

export const THEMES: Record<string, Theme> = { toy, paper, neon, sky };

// Each design option's preview branch sets this to its theme.
export const ACTIVE_THEME = 'paper';
