package com.vocafolio.common;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

/** Uncompressed sound with one channel and 16 bits per sample, the only kind stored for new audio. */
public record WavAudio(int sampleRate, byte[] samples) {

	private static final int HEADER = 44;

	private static final int PCM = 1;

	/** Reads a WAV file. Chunks other than the format and the samples are left out. */
	public static WavAudio read(byte[] file) {
		if (file.length < 12 || !name(file, 0).equals("RIFF") || !name(file, 8).equals("WAVE")) {
			throw new IllegalArgumentException("Not a WAV file");
		}
		ByteBuffer data = ByteBuffer.wrap(file).order(ByteOrder.LITTLE_ENDIAN);
		int rate = 0;
		int position = 12;
		while (position + 8 <= file.length) {
			String chunk = name(file, position);
			long size = Integer.toUnsignedLong(data.getInt(position + 4));
			int start = position + 8;
			if (chunk.equals("fmt ") && size >= 16 && start + 16 <= file.length) {
				if (data.getShort(start) != PCM || data.getShort(start + 2) != 1 || data.getShort(start + 14) != 16) {
					throw new IllegalArgumentException("Not 16-bit mono sound");
				}
				rate = data.getInt(start + 4);
			}
			else if (chunk.equals("data")) {
				// A file written while it was streamed may name a size that is too large.
				int length = (int) Math.min(size, file.length - start) / 2 * 2;
				if (rate <= 0 || length == 0) {
					break;
				}
				return new WavAudio(rate, Arrays.copyOfRange(file, start, start + length));
			}
			long next = start + size + size % 2;
			if (next > file.length) {
				break;
			}
			position = (int) next;
		}
		throw new IllegalArgumentException("A WAV file without sound");
	}

	public double seconds() {
		return samples.length / 2.0 / sampleRate;
	}

	/** The average loudness from 0 to 1. */
	public double loudness() {
		ByteBuffer data = ByteBuffer.wrap(samples).order(ByteOrder.LITTLE_ENDIAN);
		double sum = 0;
		while (data.remaining() >= 2) {
			double sample = data.getShort();
			sum += sample * sample;
		}
		return Math.sqrt(sum / (samples.length / 2)) / 32768;
	}

	/** The sound as a WAV file. */
	public byte[] file() {
		return ByteBuffer.allocate(HEADER + samples.length)
			.order(ByteOrder.LITTLE_ENDIAN)
			.put("RIFF".getBytes(StandardCharsets.US_ASCII))
			.putInt(HEADER - 8 + samples.length)
			.put("WAVEfmt ".getBytes(StandardCharsets.US_ASCII))
			.putInt(16)
			.putShort((short) PCM)
			.putShort((short) 1)
			.putInt(sampleRate)
			.putInt(sampleRate * 2)
			.putShort((short) 2)
			.putShort((short) 16)
			.put("data".getBytes(StandardCharsets.US_ASCII))
			.putInt(samples.length)
			.put(samples)
			.array();
	}

	private static String name(byte[] file, int position) {
		return new String(file, position, 4, StandardCharsets.US_ASCII);
	}

}
