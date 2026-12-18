#!/usr/bin/env node

/**
 * Original "quirky garden defense" soundtrack and SFX generator.
 *
 * The generator intentionally uses only synthesized instruments and seeded noise:
 * there are no sampled or copied sounds from Plants vs. Zombies or other games.
 * It keeps the project's existing filenames so Cocos Creator UUIDs and call sites
 * remain unchanged.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SAMPLE_RATE = 44100;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT_DIR = path.resolve(ROOT, 'assets/resources/sounds');
const TEMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'garden-audio-'));

let randomState = 0x7f4a7c15;
function random() {
  randomState ^= randomState << 13;
  randomState ^= randomState >>> 17;
  randomState ^= randomState << 5;
  return ((randomState >>> 0) / 4294967296) * 2 - 1;
}

function midi(note) {
  return 440 * Math.pow(2, (note - 69) / 12);
}

function equalPowerPan(pan) {
  const angle = ((Math.max(-1, Math.min(1, pan)) + 1) * Math.PI) / 4;
  return [Math.cos(angle), Math.sin(angle)];
}

function envelope(t, duration, attack, decay, sustain, release) {
  if (t < 0 || t >= duration) return 0;
  if (t < attack) return t / Math.max(attack, 0.0001);
  if (t < attack + decay) {
    const u = (t - attack) / Math.max(decay, 0.0001);
    return 1 + (sustain - 1) * u;
  }
  if (t > duration - release) {
    return sustain * Math.max(0, (duration - t) / Math.max(release, 0.0001));
  }
  return sustain;
}

class Track {
  constructor(duration, channels = 2) {
    this.duration = duration;
    this.length = Math.ceil(duration * SAMPLE_RATE);
    this.left = new Float64Array(this.length);
    this.right = channels === 2 ? new Float64Array(this.length) : this.left;
    this.channels = channels;
  }

  add(start, duration, render, amplitude = 1, pan = 0) {
    const begin = Math.max(0, Math.floor(start * SAMPLE_RATE));
    const end = Math.min(this.length, Math.ceil((start + duration) * SAMPLE_RATE));
    const [gainL, gainR] = equalPowerPan(pan);
    for (let index = begin; index < end; index += 1) {
      const t = index / SAMPLE_RATE - start;
      const value = render(t, duration, index) * amplitude;
      this.left[index] += value * gainL;
      if (this.channels === 2) this.right[index] += value * gainR;
    }
  }

  echo(delays, wet = 0.11, feedback = 0.32) {
    for (let channelIndex = 0; channelIndex < this.channels; channelIndex += 1) {
      const channel = channelIndex === 0 ? this.left : this.right;
      for (const seconds of delays) {
        const delay = Math.max(1, Math.floor(seconds * SAMPLE_RATE));
        for (let index = delay; index < channel.length; index += 1) {
          channel[index] += channel[index - delay] * wet;
        }
        wet *= feedback;
      }
    }
    return this;
  }

  finish(targetPeak = 0.9, fadeMilliseconds = 4) {
    const fade = Math.floor((fadeMilliseconds / 1000) * SAMPLE_RATE);
    if (fade > 0) {
      for (let index = 0; index < Math.min(fade, this.length); index += 1) {
        const gainIn = index / fade;
        const gainOut = (fade - index) / fade;
        this.left[index] *= gainIn;
        this.left[this.length - 1 - index] *= gainOut;
        if (this.channels === 2) {
          this.right[index] *= gainIn;
          this.right[this.length - 1 - index] *= gainOut;
        }
      }
    }

    let peak = 0;
    let dcL = 0;
    let dcR = 0;
    for (let index = 0; index < this.length; index += 1) {
      dcL += this.left[index];
      dcR += this.right[index];
    }
    dcL /= this.length;
    dcR /= this.length;
    for (let index = 0; index < this.length; index += 1) {
      this.left[index] = Math.tanh((this.left[index] - dcL) * 1.08);
      if (this.channels === 2) this.right[index] = Math.tanh((this.right[index] - dcR) * 1.08);
      peak = Math.max(peak, Math.abs(this.left[index]), Math.abs(this.right[index]));
    }
    const scale = peak > 0 ? targetPeak / peak : 1;
    for (let index = 0; index < this.length; index += 1) {
      this.left[index] *= scale;
      if (this.channels === 2) this.right[index] *= scale;
    }
    return this;
  }

  writeWav(filePath) {
    const bytesPerFrame = this.channels * 2;
    const dataSize = this.length * bytesPerFrame;
    const output = Buffer.allocUnsafe(44 + dataSize);
    output.write('RIFF', 0);
    output.writeUInt32LE(36 + dataSize, 4);
    output.write('WAVE', 8);
    output.write('fmt ', 12);
    output.writeUInt32LE(16, 16);
    output.writeUInt16LE(1, 20);
    output.writeUInt16LE(this.channels, 22);
    output.writeUInt32LE(SAMPLE_RATE, 24);
    output.writeUInt32LE(SAMPLE_RATE * bytesPerFrame, 28);
    output.writeUInt16LE(bytesPerFrame, 32);
    output.writeUInt16LE(16, 34);
    output.write('data', 36);
    output.writeUInt32LE(dataSize, 40);
    let offset = 44;
    for (let index = 0; index < this.length; index += 1) {
      output.writeInt16LE(Math.round(Math.max(-1, Math.min(1, this.left[index])) * 32767), offset);
      offset += 2;
      if (this.channels === 2) {
        output.writeInt16LE(Math.round(Math.max(-1, Math.min(1, this.right[index])) * 32767), offset);
        offset += 2;
      }
    }
    fs.writeFileSync(filePath, output);
  }
}

function tone(track, start, duration, note, amplitude, instrument = 'mallet', pan = 0, vibrato = 0) {
  const frequency = typeof note === 'number' && note < 128 ? midi(note) : note;
  const presets = {
    mallet: { attack: 0.004, decay: 0.16, sustain: 0.22, release: 0.1 },
    pluck: { attack: 0.003, decay: 0.11, sustain: 0.34, release: 0.08 },
    bass: { attack: 0.008, decay: 0.12, sustain: 0.72, release: 0.08 },
    reed: { attack: 0.035, decay: 0.08, sustain: 0.8, release: 0.09 },
    pad: { attack: 0.22, decay: 0.28, sustain: 0.72, release: 0.35 },
    brass: { attack: 0.02, decay: 0.12, sustain: 0.68, release: 0.12 },
    organ: { attack: 0.012, decay: 0.04, sustain: 0.9, release: 0.08 },
    bell: { attack: 0.002, decay: 0.45, sustain: 0.12, release: 0.3 },
  };
  const preset = presets[instrument] || presets.mallet;
  track.add(start, duration, (t, total) => {
    const env = envelope(t, total, preset.attack, preset.decay, preset.sustain, Math.min(preset.release, total * 0.45));
    const wobble = vibrato ? 1 + 0.004 * Math.sin(Math.PI * 2 * vibrato * t) : 1;
    const phase = Math.PI * 2 * frequency * wobble * t;
    let value = 0;
    switch (instrument) {
      case 'mallet':
        value = Math.sin(phase) + 0.52 * Math.sin(phase * 2.01) * Math.exp(-5 * t) + 0.2 * Math.sin(phase * 3.98) * Math.exp(-9 * t);
        break;
      case 'pluck':
        value = Math.sin(phase) + 0.34 * Math.sin(phase * 2) + 0.14 * Math.sin(phase * 3);
        value *= Math.exp(-1.8 * t);
        break;
      case 'bass':
        value = Math.sin(phase) + 0.27 * Math.sin(phase * 2) + 0.08 * Math.sin(phase * 3);
        break;
      case 'reed':
        value = Math.sin(phase) + 0.42 * Math.sin(phase * 3) + 0.16 * Math.sin(phase * 5);
        value *= 0.74 + 0.26 * Math.sin(Math.PI * Math.min(1, t / 0.08));
        break;
      case 'pad':
        value = Math.sin(phase) + 0.3 * Math.sin(phase * 1.004) + 0.18 * Math.sin(phase * 2);
        break;
      case 'brass':
        for (let harmonic = 1; harmonic <= 7; harmonic += 1) value += Math.sin(phase * harmonic) / harmonic;
        value *= 0.72;
        break;
      case 'organ':
        value = Math.sin(phase) + 0.46 * Math.sin(phase * 2) + 0.2 * Math.sin(phase * 4);
        break;
      case 'bell':
        value = Math.sin(phase) + 0.54 * Math.sin(phase * 2.71) + 0.3 * Math.sin(phase * 4.08);
        value *= Math.exp(-1.25 * t);
        break;
      default:
        value = Math.sin(phase);
    }
    return value * env;
  }, amplitude, pan);
}

function noiseBurst(track, start, duration, amplitude, color = 'white', pan = 0, decay = 7) {
  let previous = 0;
  let low = 0;
  track.add(start, duration, (t) => {
    const value = random();
    low = low * 0.94 + value * 0.06;
    let colored = value;
    if (color === 'high') colored = value - previous;
    if (color === 'low') colored = low * 3;
    previous = value;
    return colored * Math.exp(-decay * t);
  }, amplitude, pan);
}

function pitchSweep(track, start, duration, fromHz, toHz, amplitude, wave = 'sine', pan = 0) {
  let phase = 0;
  track.add(start, duration, (t, total) => {
    const u = Math.min(1, t / total);
    const frequency = fromHz * Math.pow(toHz / fromHz, u);
    phase += (Math.PI * 2 * frequency) / SAMPLE_RATE;
    const env = Math.sin(Math.PI * u) * Math.exp(-0.8 * u);
    const base = wave === 'square' ? Math.sign(Math.sin(phase)) : Math.sin(phase);
    return base * env;
  }, amplitude, pan);
}

function kick(track, start, amplitude = 0.6, pan = 0) {
  let phase = 0;
  track.add(start, 0.34, (t) => {
    const frequency = 45 + 105 * Math.exp(-25 * t);
    phase += (Math.PI * 2 * frequency) / SAMPLE_RATE;
    return Math.sin(phase) * Math.exp(-12 * t);
  }, amplitude, pan);
}

function snare(track, start, amplitude = 0.28, pan = 0) {
  noiseBurst(track, start, 0.19, amplitude, 'high', pan, 15);
  tone(track, start, 0.14, 174, amplitude * 0.45, 'bass', pan);
}

function hat(track, start, amplitude = 0.07, pan = 0) {
  noiseBurst(track, start, 0.065, amplitude, 'high', pan, 42);
}

function woodblock(track, start, amplitude = 0.12, pan = 0) {
  tone(track, start, 0.075, 1120, amplitude, 'mallet', pan);
  tone(track, start, 0.055, 1680, amplitude * 0.38, 'mallet', -pan);
}

function makeGardenBgm() {
  const bpm = 96;
  const beat = 60 / bpm;
  const bars = 32;
  const track = new Track(bars * 4 * beat);
  const progression = [
    { root: 48, chord: [60, 64, 67, 71] },
    { root: 45, chord: [57, 60, 64, 69] },
    { root: 41, chord: [53, 57, 60, 64] },
    { root: 43, chord: [55, 59, 62, 67] },
    { root: 40, chord: [52, 55, 59, 64] },
    { root: 45, chord: [57, 60, 64, 67] },
    { root: 38, chord: [50, 53, 57, 62] },
    { root: 43, chord: [55, 59, 62, 65] },
  ];
  const melody = [
    [0, 76, 0.5], [0.75, 79, 0.25], [1, 81, 0.5], [1.75, 79, 0.25], [2, 76, 0.5], [2.75, 74, 0.25], [3, 72, 0.72],
    [4, 72, 0.5], [4.75, 76, 0.25], [5, 79, 0.5], [5.75, 81, 0.25], [6, 79, 0.5], [6.75, 76, 0.25], [7, 72, 0.72],
    [8, 69, 0.5], [8.75, 72, 0.25], [9, 76, 0.5], [9.75, 74, 0.25], [10, 72, 0.5], [10.75, 69, 0.25], [11, 67, 0.72],
    [12, 71, 0.5], [12.75, 74, 0.25], [13, 79, 0.5], [13.75, 77, 0.25], [14, 74, 0.5], [14.75, 71, 0.25], [15, 67, 0.72],
    [16, 71, 0.42], [16.5, 74, 0.42], [17, 76, 0.42], [17.5, 79, 0.42], [18, 76, 0.5], [18.75, 74, 0.25], [19, 71, 0.72],
    [20, 69, 0.42], [20.5, 72, 0.42], [21, 76, 0.42], [21.5, 81, 0.42], [22, 79, 0.5], [22.75, 76, 0.25], [23, 72, 0.72],
    [24, 74, 0.5], [24.75, 77, 0.25], [25, 81, 0.5], [25.75, 77, 0.25], [26, 74, 0.5], [26.75, 72, 0.25], [27, 69, 0.72],
    [28, 71, 0.42], [28.5, 74, 0.42], [29, 77, 0.42], [29.5, 74, 0.42], [30, 72, 0.42], [30.5, 71, 0.42], [31, 67, 0.88],
  ];

  for (let bar = 0; bar < bars; bar += 1) {
    const start = bar * 4 * beat;
    const harmony = progression[bar % progression.length];
    const energy = bar < 8 ? 0.82 : bar < 24 ? 1 : 0.92;

    for (const chordNote of harmony.chord) {
      tone(track, start, 3.92 * beat, chordNote - 12, 0.032 * energy, 'pad', (chordNote % 2 ? -0.42 : 0.42), 4.2);
    }

    const bassPattern = [harmony.root, harmony.root + 7, harmony.root + 12, harmony.root + 7];
    bassPattern.forEach((noteValue, index) => {
      tone(track, start + index * beat, 0.72 * beat, noteValue - 12, 0.12 * energy, 'bass', -0.08);
    });

    const arpOrder = [0, 1, 2, 1, 3, 2, 1, 2];
    arpOrder.forEach((chordIndex, index) => {
      const noteValue = harmony.chord[chordIndex] + 12;
      tone(track, start + index * beat * 0.5, beat * 0.35, noteValue, 0.052 * energy, 'pluck', index % 2 ? 0.32 : -0.32);
    });

    kick(track, start, 0.32 * energy);
    kick(track, start + 2 * beat, 0.25 * energy);
    snare(track, start + beat, 0.13 * energy, -0.1);
    snare(track, start + 3 * beat, 0.14 * energy, 0.1);
    for (let eighth = 0; eighth < 8; eighth += 1) {
      hat(track, start + eighth * beat * 0.5, (eighth % 2 ? 0.037 : 0.025) * energy, eighth % 2 ? 0.45 : -0.45);
    }
    if (bar % 2 === 1) woodblock(track, start + 3.5 * beat, 0.07, 0.3);
  }

  for (let phrase = 0; phrase < 4; phrase += 1) {
    const base = phrase * 8 * 4 * beat;
    const variation = phrase === 2 ? 12 : 0;
    for (const [beatOffset, noteValue, length] of melody) {
      const instrument = phrase === 2 ? 'mallet' : 'reed';
      const adjustedNote = phrase === 3 && beatOffset > 23 ? noteValue + 12 : noteValue + variation;
      tone(track, base + beatOffset * beat, length * beat, adjustedNote, phrase === 0 ? 0.06 : 0.073, instrument, 0.08, 5.1);
    }
  }

  for (let bar = 3; bar < bars; bar += 4) {
    const start = (bar * 4 + 3.25) * beat;
    tone(track, start, 0.7 * beat, 84, 0.035, 'bell', -0.45);
    tone(track, start + 0.18 * beat, 0.65 * beat, 88, 0.03, 'bell', 0.45);
  }

  return track.echo([0.083, 0.137, 0.211], 0.075, 0.52).finish(0.82, 0);
}

function makeBossBgm() {
  const bpm = 132;
  const beat = 60 / bpm;
  const bars = 16;
  const track = new Track(bars * 4 * beat);
  const progression = [
    { root: 38, chord: [50, 53, 57] },
    { root: 34, chord: [46, 50, 53] },
    { root: 31, chord: [43, 46, 50] },
    { root: 33, chord: [45, 49, 52] },
  ];
  const motif = [62, 65, 64, 62, 69, 68, 65, 61];

  for (let bar = 0; bar < bars; bar += 1) {
    const start = bar * 4 * beat;
    const harmony = progression[bar % 4];
    const energy = bar < 4 ? 0.86 : 1;
    for (const noteValue of harmony.chord) {
      tone(track, start, 3.92 * beat, noteValue, 0.045 * energy, 'organ', noteValue % 2 ? -0.35 : 0.35);
    }
    for (let eighth = 0; eighth < 8; eighth += 1) {
      const bassNote = eighth % 4 === 2 ? harmony.root + 7 : harmony.root;
      tone(track, start + eighth * beat * 0.5, 0.4 * beat, bassNote, 0.105 * energy, 'bass', -0.12);
      hat(track, start + eighth * beat * 0.5, (eighth % 2 ? 0.045 : 0.028) * energy, eighth % 2 ? 0.38 : -0.38);
    }
    kick(track, start, 0.46 * energy);
    kick(track, start + 1.5 * beat, 0.25 * energy);
    kick(track, start + 2 * beat, 0.41 * energy);
    snare(track, start + beat, 0.19 * energy);
    snare(track, start + 3 * beat, 0.21 * energy);
    if (bar % 2 === 0) {
      harmony.chord.forEach((noteValue, index) => tone(track, start, 0.52 * beat, noteValue + 12, 0.045, 'brass', index * 0.22 - 0.22));
      harmony.chord.forEach((noteValue, index) => tone(track, start + 2.75 * beat, 0.48 * beat, noteValue + 12, 0.035, 'brass', 0.22 - index * 0.22));
    }
    for (let step = 0; step < 8; step += 1) {
      const transpose = bar % 4 === 3 ? -1 : 0;
      tone(track, start + step * 0.5 * beat, 0.33 * beat, motif[step] + 12 + transpose, 0.045, 'mallet', step % 2 ? 0.3 : -0.3);
    }
  }
  return track.echo([0.071, 0.121, 0.181], 0.065, 0.5).finish(0.86, 0);
}

function makeClick() {
  const track = new Track(0.19);
  pitchSweep(track, 0, 0.09, 760, 1280, 0.42);
  woodblock(track, 0.018, 0.22, 0.15);
  return track.finish(0.78);
}

function makeCoin() {
  const track = new Track(0.72);
  [84, 88, 91].forEach((noteValue, index) => tone(track, index * 0.075, 0.48, noteValue, 0.23 - index * 0.025, 'bell', index * 0.35 - 0.35));
  return track.echo([0.08, 0.14], 0.12, 0.45).finish(0.86);
}

function makeGem() {
  const track = new Track(0.92);
  [88, 91, 95, 100].forEach((noteValue, index) => tone(track, index * 0.085, 0.62, noteValue, 0.18, 'bell', index % 2 ? 0.5 : -0.5));
  noiseBurst(track, 0.05, 0.32, 0.025, 'high', 0, 9);
  return track.echo([0.095, 0.19], 0.1, 0.5).finish(0.86);
}

function makeHit() {
  const track = new Track(0.19);
  pitchSweep(track, 0, 0.13, 260, 95, 0.45);
  noiseBurst(track, 0.005, 0.1, 0.17, 'low', 0.1, 27);
  tone(track, 0.008, 0.09, 470, 0.12, 'pluck', -0.1);
  return track.finish(0.82, 2);
}

function makePotLand() {
  const track = new Track(0.58);
  noiseBurst(track, 0, 0.34, 0.2, 'low', -0.15, 9);
  pitchSweep(track, 0, 0.25, 145, 62, 0.38);
  tone(track, 0.025, 0.34, 1320, 0.12, 'bell', 0.28);
  return track.echo([0.06], 0.05, 0.4).finish(0.84);
}

function makeMerge() {
  const track = new Track(1.05);
  pitchSweep(track, 0, 0.48, 180, 920, 0.16, 'sine', -0.25);
  noiseBurst(track, 0, 0.52, 0.055, 'high', 0.1, 3.5);
  [72, 76, 79, 84].forEach((noteValue, index) => tone(track, 0.18 + index * 0.085, 0.62, noteValue, 0.16, 'bell', index % 2 ? 0.42 : -0.42));
  return track.echo([0.09, 0.17], 0.1, 0.5).finish(0.87);
}

function makeFreeze() {
  const track = new Track(1.12);
  pitchSweep(track, 0, 0.42, 720, 2100, 0.12);
  noiseBurst(track, 0.06, 0.76, 0.075, 'high', 0, 4.5);
  [91, 95, 98, 102].forEach((noteValue, index) => tone(track, 0.12 + index * 0.1, 0.7, noteValue, 0.12, 'bell', index % 2 ? 0.55 : -0.55));
  return track.echo([0.075, 0.135], 0.12, 0.5).finish(0.86);
}

function makeSlow() {
  const track = new Track(0.66);
  pitchSweep(track, 0, 0.46, 420, 95, 0.32, 'sine', -0.2);
  pitchSweep(track, 0.08, 0.48, 310, 72, 0.25, 'sine', 0.25);
  noiseBurst(track, 0.03, 0.45, 0.06, 'low', 0, 7);
  return track.echo([0.055], 0.08, 0.4).finish(0.82);
}

function makeCrit() {
  const track = new Track(0.62);
  noiseBurst(track, 0, 0.18, 0.35, 'high', 0, 24);
  pitchSweep(track, 0, 0.26, 155, 48, 0.58);
  tone(track, 0.055, 0.42, 84, 0.18, 'bell', 0.28);
  return track.echo([0.045], 0.06, 0.4).finish(0.91, 2);
}

function makeUnlock() {
  const track = new Track(2.55);
  pitchSweep(track, 0, 0.75, 120, 680, 0.12);
  noiseBurst(track, 0.05, 0.8, 0.04, 'high', 0, 3.5);
  const notes = [60, 64, 67, 72, 76, 79, 84];
  notes.forEach((noteValue, index) => tone(track, 0.18 + index * 0.16, 0.9, noteValue, 0.13, index < 3 ? 'mallet' : 'bell', index % 2 ? 0.42 : -0.42));
  [72, 76, 79].forEach((noteValue, index) => tone(track, 1.34, 1.0, noteValue, 0.09, 'pad', index * 0.35 - 0.35));
  return track.echo([0.11, 0.22], 0.1, 0.55).finish(0.88);
}

function makeWinWave() {
  const track = new Track(1.22);
  [67, 72, 76, 79].forEach((noteValue, index) => tone(track, index * 0.105, 0.72, noteValue, 0.17, 'mallet', index % 2 ? 0.4 : -0.4));
  tone(track, 0.43, 0.72, 84, 0.16, 'bell', 0.1);
  return track.echo([0.09, 0.16], 0.09, 0.5).finish(0.87);
}

function makeWinStage() {
  const track = new Track(2.85);
  const phrase = [[0, 60], [0.22, 64], [0.44, 67], [0.72, 72], [1.02, 67], [1.24, 72], [1.48, 76], [1.78, 79]];
  phrase.forEach(([start, noteValue], index) => tone(track, start, index === phrase.length - 1 ? 0.92 : 0.48, noteValue, 0.15, index < 4 ? 'brass' : 'bell', index % 2 ? 0.35 : -0.35));
  [60, 64, 67, 72].forEach((noteValue, index) => tone(track, 1.78, 0.9, noteValue, 0.085, 'organ', index * 0.24 - 0.36));
  kick(track, 0, 0.28);
  kick(track, 0.72, 0.24);
  snare(track, 1.46, 0.14);
  return track.echo([0.1, 0.21], 0.095, 0.52).finish(0.9);
}

function makeFail() {
  const track = new Track(2.62);
  [[0, 64], [0.38, 61], [0.76, 57], [1.18, 52], [1.58, 49]].forEach(([start, noteValue], index) => {
    tone(track, start, index === 4 ? 0.88 : 0.54, noteValue, 0.12, 'reed', index % 2 ? 0.25 : -0.25, 4.8);
  });
  pitchSweep(track, 1.42, 0.82, 120, 52, 0.16);
  return track.echo([0.12, 0.23], 0.08, 0.48).finish(0.83);
}

function creatureVoice(duration, fromHz, toHz, rasp, pattern) {
  const track = new Track(duration);
  let phase = 0;
  let lowNoise = 0;
  track.add(0, duration - 0.04, (t, total) => {
    const u = t / total;
    const frequency = fromHz * Math.pow(toHz / fromHz, u) * (1 + 0.055 * Math.sin(Math.PI * 2 * pattern * t));
    phase += (Math.PI * 2 * frequency) / SAMPLE_RATE;
    const rawNoise = random();
    lowNoise = lowNoise * 0.9 + rawNoise * 0.1;
    const voiced = Math.sin(phase) + 0.38 * Math.sin(phase * 2) + 0.21 * Math.sin(phase * 3);
    const shape = Math.sin(Math.PI * Math.min(1, u)) * (0.72 + 0.28 * Math.sin(Math.PI * 2 * pattern * t));
    return (voiced * (1 - rasp) + lowNoise * 3 * rasp) * shape;
  }, 0.42, 0);
  return track.echo([0.045], 0.055, 0.38).finish(0.82);
}

function makeDog() {
  const track = new Track(0.92);
  const voice = creatureVoice(0.92, 185, 92, 0.32, 6.5);
  track.left.set(voice.left);
  track.right.set(voice.right);
  pitchSweep(track, 0.03, 0.24, 420, 155, 0.16, 'square');
  noiseBurst(track, 0.02, 0.3, 0.09, 'low', 0, 10);
  return track.finish(0.84);
}

function makePig() {
  const track = new Track(0.78);
  pitchSweep(track, 0, 0.28, 260, 110, 0.28, 'square');
  pitchSweep(track, 0.27, 0.3, 220, 92, 0.23, 'square', 0.15);
  noiseBurst(track, 0, 0.52, 0.12, 'low', -0.1, 8);
  // Kept below the combat peaks: the dense square-wave snort sounds louder
  // than its measured peak and otherwise masks the music on phone speakers.
  return track.finish(0.62);
}

function makeZombieOne() {
  return creatureVoice(1.42, 118, 73, 0.3, 2.1);
}

function makeZombieTwo() {
  const track = creatureVoice(0.92, 86, 128, 0.38, 3.4);
  pitchSweep(track, 0.5, 0.3, 116, 69, 0.1);
  return track.finish(0.82);
}

function makeAlarm() {
  const track = new Track(2.75);
  for (let pulse = 0; pulse < 4; pulse += 1) {
    const start = pulse * 0.56;
    pitchSweep(track, start, 0.46, pulse % 2 ? 510 : 330, pulse % 2 ? 330 : 510, 0.18, 'sine', pulse % 2 ? 0.35 : -0.35);
    kick(track, start, 0.42);
    tone(track, start, 0.45, pulse % 2 ? 53 : 50, 0.14, 'brass', 0);
  }
  noiseBurst(track, 0, 2.35, 0.026, 'high', 0, 0.9);
  return track.echo([0.11, 0.2], 0.09, 0.5).finish(0.88);
}

const assets = [
  ['BGM1', 'music', makeGardenBgm],
  ['bgBoss', 'music', makeBossBgm],
  ['Arlam', 'effect', makeAlarm],
  ['click', 'effect', makeClick],
  ['coin', 'effect', makeCoin],
  ['dog', 'effect', makeDog],
  ['fail', 'effect', makeFail],
  ['flower_pot_land', 'effect', makePotLand],
  ['gem', 'effect', makeGem],
  ['hit', 'effect', makeHit],
  ['merge_success', 'effect', makeMerge],
  ['pig', 'effect', makePig],
  ['skill_crit', 'effect', makeCrit],
  ['skill_freeze', 'effect', makeFreeze],
  ['skill_slow', 'effect', makeSlow],
  ['unlock_plant', 'effect', makeUnlock],
  ['win_stage', 'effect', makeWinStage],
  ['win_wave', 'effect', makeWinWave],
  ['zb1', 'effect', makeZombieOne],
  ['zb2', 'effect', makeZombieTwo],
];

try {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  for (const [name, type, render] of assets) {
    randomState = (0x7f4a7c15 ^ [...name].reduce((sum, char) => sum + char.charCodeAt(0), 0)) >>> 0;
    const wavPath = path.join(TEMP_DIR, `${name}.wav`);
    const mp3Path = path.join(TEMP_DIR, `${name}.mp3`);
    const track = render();
    track.writeWav(wavPath);
    const bitrate = type === 'music' ? '160k' : '128k';
    const result = spawnSync('ffmpeg', [
      '-hide_banner', '-loglevel', 'error', '-y', '-i', wavPath,
      '-codec:a', 'libmp3lame', '-b:a', bitrate,
      '-ar', String(SAMPLE_RATE),
      '-metadata', `title=${name}`,
      '-metadata', 'artist=Original Garden Defense Sound Set',
      '-metadata', 'comment=Procedurally synthesized original audio; no third-party samples',
      mp3Path,
    ], { encoding: 'utf8' });
    if (result.status !== 0) throw new Error(`ffmpeg failed for ${name}: ${result.stderr}`);
    fs.copyFileSync(mp3Path, path.join(OUTPUT_DIR, `${name}.mp3`));
    process.stdout.write(`${name}.mp3\t${track.duration.toFixed(2)}s\t${bitrate}\n`);
  }
} finally {
  fs.rmSync(TEMP_DIR, { recursive: true, force: true });
}
