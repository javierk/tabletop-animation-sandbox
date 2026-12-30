import * as THREE from 'three';

// Finds the card under the pointer. Only the nearest hit counts: if that card
// is not interactable (e.g. buried in the deck), nothing is picked, so the
// pointer can never "reach through" to a card below.
export class RaycastManager {
  // getOccluders() returns objects (e.g. dice meshes) that block the pointer:
  // a card behind one of them is not picked.
  constructor(camera, cards, getOccluders = () => []) {
    this.camera = camera;
    this.raycaster = new THREE.Raycaster();
    this.bodies = cards.map((c) => c.body);
    this.getOccluders = getOccluders;
    // Other card-like objects (relic tokens, M8) whose meshes carry userData.card; set by their owner.
    this.getExtraTargets = () => [];
  }

  pick(ndc) {
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.intersectObjects([...this.bodies, ...this.getExtraTargets()], false)[0];
    const card = hit?.object.userData.card;
    if (!card?.interactable) return null;
    const blocker = this.raycaster.intersectObjects(this.getOccluders(), true)[0];
    return blocker && blocker.distance < hit.distance ? null : card;
  }
}
