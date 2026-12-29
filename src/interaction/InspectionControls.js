// Touch-friendly "Add weapon" / Return buttons, shown only while a card is inspected.
// (Flipping is still on the F key and right click; touch users cannot flip while inspecting.)
// onAddWeapon(): makes the inspected card the active weapon. isWeapon(card): hides the button for the current weapon.
// onSlay(): puts the inspected card on the SlayedMonsters pile. canSlay(card): false hides the button (card already in the pile, or pile full).
export class InspectionControls {
  constructor(selection, { onAddWeapon, isWeapon = () => false, onSlay, canSlay = () => true }) {
    this.selection = selection;
    this.el = document.createElement('div');
    this.el.id = 'inspect-controls';
    this.el.hidden = true;
    this.addWeapon = this._button('Add weapon', onAddWeapon);
    this.slay = this._button('Slay', onSlay);
    this._button('Return', () => selection.returnSelected());
    document.body.append(this.el);
    this.offs = [
      selection.on('inspect', (card) => { this.addWeapon.hidden = isWeapon(card); this.slay.hidden = !canSlay(card); this.el.hidden = false; }),
      selection.on('release', () => { this.el.hidden = true; }),
    ];
  }

  _button(label, action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.addEventListener('click', action);
    this.el.append(b);
    return b;
  }

  dispose() {
    this.offs.forEach((off) => off());
    this.el.remove();
  }
}
