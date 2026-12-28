/** Gives the mouse to the view: raw, without the system's acceleration, where the system allows it. */
export function lockPointer(element: Element) {
  const locking: Promise<void> | undefined = element.requestPointerLock({ unadjustedMovement: true });
  // refused at times, as when the page is not in front: the next click on the picture asks again
  locking?.catch(() => element.requestPointerLock()).catch(() => {});
}
