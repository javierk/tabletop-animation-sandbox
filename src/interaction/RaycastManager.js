import * as THREE from 'three';

// Finds the card under the pointer. Only the nearest hit counts: if that card
// is not interactable (e.g. buried in the deck), nothing is picked, so the
// pointer can never "reach through" to a card below.
export class RaycastManager {
  constructor(camera, cards) {
    this.camera = camera;
    this.raycaster = new THREE.Raycaster();
    this.bodies = cards.map((c) => c.body);
  }

  pick(ndc) {
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.intersectObjects(this.bodies, false)[0];
    const card = hit?.object.userData.card;
    return card?.interactable ? card : null;
  }
}
