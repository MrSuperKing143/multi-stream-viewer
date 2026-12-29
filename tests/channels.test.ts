import { describe, expect, it } from "vitest";

import { parseChannel, parseChannelList } from "@/lib/channels";

describe("parseChannel", () => {
  it.each([
    ["Foo_Bar", "foo_bar"],
    ["@foo", "foo"],
    ["https://www.twitch.tv/foo", "foo"],
    ["twitch.tv/foo/", "foo"],
    ["m.twitch.tv/foo?sr=a", "foo"],
    ["https://www.twitch.tv/foo/videos", "foo"],
    ["https://www.twitch.tv/popout/foo/chat?popout=", "foo"],
    ["https://player.twitch.tv/?channel=foo&parent=x.com", "foo"],
  ])("reads %s", (input, expected) => {
    expect(parseChannel(input)).toBe(expected);
  });

  it.each([
    "",
    "not a channel",
    "https://www.twitch.tv/videos/123456",
    "https://www.twitch.tv/directory",
    "https://www.twitch.tv/",
    "https://youtube.com/foo",
    "https://nottwitch.tv/foo",
    "foo/../../bar",
  ])("rejects %j", (input) => {
    expect(parseChannel(input)).toBeNull();
  });
});

it("sorts a pasted list into new, duplicate and invalid", () => {
  expect(parseChannelList("one, two\nONE three! four", ["two"])).toEqual({
    channels: ["one", "four"],
    duplicates: ["two"],
    invalid: ["three!"],
  });
});
