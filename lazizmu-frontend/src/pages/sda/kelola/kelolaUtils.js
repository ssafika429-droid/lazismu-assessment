import { formatWeight, weightToCents } from "../../../services/questionBankReadiness";

export const COLORS = ["#ff5722", "#f59e0b", "#0ea5e9", "#10b981", "#8b5cf6", "#ec4899", "#64748b", "#14b8a6"];
export const percent = (weight) => formatWeight(weight);
export const totalWeightCents = (indicators) =>
  indicators.reduce((sum, indicator) => sum + (weightToCents(indicator.weight) ?? 0), 0);
