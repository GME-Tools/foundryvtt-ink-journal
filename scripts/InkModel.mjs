export class InkModel extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    const f = foundry.data.fields;

    return {
      width: new f.NumberField({ integer: true, positive: true, initial: 1400 }),
      height: new f.NumberField({ integer: true, positive: true, initial: 900 }),

      tool: new f.SchemaField({
        mode: new f.StringField({ initial: "pen" }),
        eraserMode: new f.StringField({ initial: "pixel" }),
        color: new f.StringField({ initial: "#111111" }),
        baseSize: new f.NumberField({ positive: true, initial: 2.5 }),
        alpha: new f.NumberField({ min: 0, max: 1, initial: 1.0 })
      }),

      strokes: new f.ArrayField(new f.ObjectField({}), { initial: [] })
    };
  }
}
