import type { Passage } from "../../lib/content/schema";
import { beesInTheCity } from "./bees-in-the-city";
import { nightTrains } from "./night-trains";
import { whyForgettingHelps } from "./why-forgetting-helps";

/** Hand-written, hand-checked sample passages. Together they cover all 14 question types. */
export const SEED_PASSAGES: Passage[] = [beesInTheCity, nightTrains, whyForgettingHelps];
