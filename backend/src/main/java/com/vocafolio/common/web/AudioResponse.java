package com.vocafolio.common.web;

import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

/** Sends sound. As a resource it can be asked for in parts, which players need to jump to a place. */
public final class AudioResponse {

	private static final MediaType WAV = MediaType.valueOf("audio/wav");

	private AudioResponse() {
	}

	public static ResponseEntity<Resource> wav(byte[] audio) {
		return of(WAV, audio);
	}

	public static ResponseEntity<Resource> of(MediaType type, byte[] audio) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).contentType(type).body(new ByteArrayResource(audio));
	}

}
