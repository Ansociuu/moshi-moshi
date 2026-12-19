import type { Context, SessionFlavor } from "grammy";
import type { BotSessionData } from "../db/grammy-session.js";

export type BotContext = Context & SessionFlavor<BotSessionData>;
