import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";

const FADE_OUT_MS = 1_600;
const players = [];
let gestured = false;

class FakeAudio {
  paused = true;
  currentTime = 0;
  plays = 0;
  constructor() {
    players.push(this);
  }
  play() {
    this.plays++;
    if (!gestured) return Promise.reject(new DOMException("no gesture", "NotAllowedError"));
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
}

class FakeNode {
  constructor(context) {
    this.context = context;
    this.gain = { value: 0, cancelScheduledValues() {}, setTargetAtTime: (v) => (this.level = v) };
  }
  connect(next) {
    return next;
  }
  disconnect() {}
}

class FakeAudioContext {
  state = "running";
  currentTime = 0;
  destination = {};
  createGain() {
    return new FakeNode(this);
  }
  createMediaElementSource() {
    return new FakeNode(this);
  }
  decodeAudioData() {
    return Promise.resolve({});
  }
}

globalThis.window = globalThis;
globalThis.Audio = FakeAudio;
globalThis.AudioContext = FakeAudioContext;
globalThis.fetch = () => Promise.resolve(new Response(new ArrayBuffer(0)));
Object.defineProperty(navigator, "userActivation", {
  value: {
    get hasBeenActive() {
      return gestured;
    },
  },
});

mock.timers.enable({ apis: ["setTimeout"] });
const audio = await import("../packages/client/src/game/audio.ts");
const playing = () => players.some((player) => !player.paused);

beforeEach(() => {
  audio.stopLobbyMusic();
  mock.timers.tick(FADE_OUT_MS);
  audio.setMuted(false);
  audio.setMusicEnabled(true);
  gestured = false;
});

test("the lobby theme is not touched before the page's first gesture", () => {
  audio.startLobbyMusic();
  assert.equal(players.length, 0);
  gestured = true;
  audio.unlockAudio();
  assert.equal(playing(), true);
});

test("a gesture the browser does not count leaves the theme to the next one", async () => {
  audio.startLobbyMusic();
  audio.unlockAudio();
  await Promise.resolve();
  assert.equal(playing(), false);
  gestured = true;
  audio.unlockAudio();
  assert.equal(playing(), true);
});

test("gestures while the theme plays do not start it again", () => {
  gestured = true;
  audio.startLobbyMusic();
  const [player] = players;
  const { plays } = player;
  audio.unlockAudio();
  audio.unlockAudio();
  assert.equal(player.plays, plays);
});

test("a muted lobby starts the theme only once unmuted", () => {
  gestured = true;
  audio.setMuted(true);
  audio.startLobbyMusic();
  audio.unlockAudio();
  assert.equal(playing(), false);
  audio.setMuted(false);
  assert.equal(playing(), true);
});

test("a lobby with music switched off never plays the theme", () => {
  gestured = true;
  audio.setMusicEnabled(false);
  audio.startLobbyMusic();
  audio.unlockAudio();
  assert.equal(playing(), false);
});

test("leaving the lobby fades the theme out, then stops it at its start", () => {
  gestured = true;
  audio.startLobbyMusic();
  const [player] = players;
  player.currentTime = 30;
  audio.stopLobbyMusic();
  assert.equal(playing(), true);
  mock.timers.tick(FADE_OUT_MS);
  assert.equal(playing(), false);
  assert.equal(player.currentTime, 0);
});

test("coming back during the fade-out keeps the theme playing", () => {
  gestured = true;
  audio.startLobbyMusic();
  audio.stopLobbyMusic();
  audio.startLobbyMusic();
  mock.timers.tick(FADE_OUT_MS);
  assert.equal(playing(), true);
});
