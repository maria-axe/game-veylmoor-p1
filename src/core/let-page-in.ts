/** time: in milliseconds. */
export const wait = (time: number) => new Promise<void>((done) => setTimeout(done, time));

/** Lets the page draw itself and answer to what was pressed, before more work: call between pieces of anything long. */
export const letPageIn = () => wait(20);
