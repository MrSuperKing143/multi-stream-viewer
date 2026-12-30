import { expect, it, vi } from "vitest";

import { onFirstInteraction } from "./interaction";

function setUp(interacted = false) {
  const page = new EventTarget();
  const user = { interacted };
  const action = vi.fn();
  const stop = onFirstInteraction(page, () => user.interacted, action);
  return { user, action, stop, send: (event: string) => page.dispatchEvent(new Event(event)) };
}

it("runs once, on the first event that counts", () => {
  const { user, action, send } = setUp();
  send("keydown");
  expect(action).not.toHaveBeenCalled();
  user.interacted = true;
  send("click");
  send("click");
  send("keydown");
  expect(action).toHaveBeenCalledTimes(1);
});

it("does not run after it is stopped, or when the user had already interacted", () => {
  const stopped = setUp();
  stopped.stop();
  stopped.user.interacted = true;
  stopped.send("click");
  expect(stopped.action).not.toHaveBeenCalled();

  const late = setUp(true);
  late.send("click");
  expect(late.action).not.toHaveBeenCalled();
});
