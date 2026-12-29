// Touch-friendly Flip / Return buttons, shown only while a card is inspected
// (touch has no right click or keyboard).
export class InspectionControls {
  constructor(selection) {
    this.selection = selection;
    this.el = document.createElement('div');
    this.el.id = 'inspect-controls';
    this.el.hidden = true;
    for (const [label, action] of [['Flip', () => selection.flipSelected()], ['Return', () => selection.returnSelected()]]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.addEventListener('click', action);
      this.el.append(b);
    }
    document.body.append(this.el);
    this.offs = [
      selection.on('inspect', () => { this.el.hidden = false; }),
      selection.on('release', () => { this.el.hidden = true; }),
    ];
  }

  dispose() {
    this.offs.forEach((off) => off());
    this.el.remove();
  }
}
