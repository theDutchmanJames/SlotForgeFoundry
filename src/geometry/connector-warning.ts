/** The field a warning points at: the settings tab, the field's id and the label of the link to it. */
export interface WarningSetting {
  tab: string;
  field: string;
  label: string;
}
/** What a connector warning says, part by part, and the setting that changes it. */
export interface ConnectorWarning {
  location: string;
  reason: string;
  advice: string;
  setting: WarningSetting | undefined;
}
/** An error that carries a connector warning. */
export type WarningError = Error & { warning: ConnectorWarning };

export function formatMm(value: number) {
  return Number(value.toFixed(4)) + ' mm';
}

// Keep a readable message for direct callers and carry the field reference
// separately so the UI never has to infer a setting from the wording.
export function connectorWarning(location: string, reason: string, advice: string, setting?: WarningSetting) {
  const error = new Error([location + '.', reason, advice].join(' ')) as WarningError;
  error.warning = { location, reason, advice, setting };
  return error;
}
