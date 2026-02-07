import { InkModel } from "./InkModel.mjs";
import { InkPageSheet } from "./InkPageSheet.mjs";

Hooks.once("init", () => {
  const TYPE = "foundryvtt-ink-journal.ink";

  CONFIG.JournalEntryPage.dataModels[TYPE] = InkModel;

  foundry.applications.apps.DocumentSheetConfig.registerSheet(
    JournalEntryPage,
    "foundryvtt-ink-journal",
    InkPageSheet, {
        types: [TYPE],
        makeDefault: true,
        label: "Ink Page"
    });
});
