import { pondArea } from './pond/index.js';
import { lakeArea } from './lake/index.js';
import { riverArea } from './river/index.js';
import { coastArea } from './coast/index.js';

export const PLAYABLE_AREAS = { pond: pondArea, lake: lakeArea, river: riverArea, coast: coastArea };
