package com.vocafolio.common;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;

import java.io.ByteArrayOutputStream;
import java.util.Arrays;

import com.vocafolio.ai.FakeAi;

import org.junit.jupiter.api.Test;

class WavAudioTests {

	@Test
	void aFileIsReadBackAsItWasWritten() {
		WavAudio tone = FakeAi.tone(2);
		WavAudio read = WavAudio.read(tone.file());
		assertThat(read.sampleRate()).isEqualTo(24000);
		assertThat(read.samples()).isEqualTo(tone.samples());
		assertThat(read.seconds()).isEqualTo(2);
		assertThat(read.loudness()).isCloseTo(8000 / Math.sqrt(2) / 32768, within(0.001));
		assertThat(new WavAudio(24000, new byte[4800]).loudness()).isZero();
	}

	@Test
	void otherChunksAreSkippedAndAWrongSizeIsLimitedToTheFile() throws Exception {
		byte[] file = FakeAi.tone(1).file();
		var withNote = new ByteArrayOutputStream();
		withNote.write(file, 0, 36);
		withNote.write(new byte[] { 'L', 'I', 'S', 'T', 3, 0, 0, 0, 1, 2, 3, 0 });
		withNote.write(file, 36, file.length - 36);
		assertThat(WavAudio.read(withNote.toByteArray()).seconds()).isEqualTo(1);

		byte[] streamed = file.clone();
		Arrays.fill(streamed, 40, 44, (byte) 0xFF);
		assertThat(WavAudio.read(streamed).seconds()).isEqualTo(1);
	}

	@Test
	void anythingElseIsRefused() {
		byte[] file = FakeAi.tone(1).file();
		byte[] stereo = file.clone();
		stereo[22] = 2;
		byte[] negativeSize = file.clone();
		Arrays.fill(negativeSize, 16, 20, (byte) 0xFF);
		for (byte[] wrong : new byte[][] { {}, "not a sound at all".getBytes(), stereo, negativeSize,
				Arrays.copyOf(file, 44), Arrays.copyOf(file, 20) }) {
			assertThatThrownBy(() -> WavAudio.read(wrong)).isInstanceOf(IllegalArgumentException.class);
		}
	}

}
