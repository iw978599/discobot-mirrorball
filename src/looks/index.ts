import { mirrorball } from './mirrorball';
import { record } from './record';
import { garden } from './garden';
import { drive } from './drive';
import { cutouts } from './cutouts';
import { bulbs } from './bulbs';
import { lanterns } from './lanterns';
import { silk } from './silk';
import type { Look } from './look';

export const LOOKS: Look[] = [mirrorball, garden, record, drive, cutouts, bulbs, lanterns, silk];
export const lookOf = (id: string | null | undefined) => LOOKS.find(look => look.id === id) ?? LOOKS[0];
