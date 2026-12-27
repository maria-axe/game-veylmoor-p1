/**
 * What the game paints its pictures with. They are kept in memory, off the graphics card: painted there, they
 * would hold up the film of the intro, behind which the world is built.
 */
export const penOf = (canvas: HTMLCanvasElement) => canvas.getContext('2d', { willReadFrequently: true })!;
