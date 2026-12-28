import { CATALOGUE } from '@/seed/catalogue';
import type { EngineOptions } from './core/types';
import { Session, type SavedSession } from './core/recorder';
import { environment } from './modules/environment';
import { aids } from './modules/aids';
import { calls } from './modules/calls';
import { water } from './modules/water';
import { power } from './modules/power';
import { yard } from './modules/yard';
import type { Module } from './core/module';

export const MODULES = [environment, aids, calls, water, yard, power] as unknown as Module[];
export const createSession = (options: EngineOptions, saved?: SavedSession) => new Session(CATALOGUE, MODULES, options, saved);
