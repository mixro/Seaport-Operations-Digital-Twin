import { CATALOGUE } from '@/seed/catalogue';
import type { EngineOptions } from './core/types';
import { Session, type SavedSession } from './core/recorder';
import { environment } from './modules/environment';
import { aids } from './modules/aids';
import { calls } from './modules/calls';
import { water } from './modules/water';
import { power } from './modules/power';
import { bulk } from './modules/bulk';
import { cargo } from './modules/cargo';
import { cruise } from './modules/cruise';
import { liquid } from './modules/liquid';
import { roro } from './modules/roro';
import { services } from './modules/services';
import { yard } from './modules/yard';
import type { Module } from './core/module';

export const MODULES = [environment, aids, calls, water, yard, bulk, cargo, liquid, roro, cruise, services, power] as unknown as Module[];
export const createSession = (options: EngineOptions, saved?: SavedSession) => new Session(CATALOGUE, MODULES, options, saved);
