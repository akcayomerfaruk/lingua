package com.vocafolio.practice;

import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.vocafolio.ai.Attempts;
import com.vocafolio.practice.PracticeState.Material;
import com.vocafolio.practice.SoundDrafts.Analysis;
import com.vocafolio.practice.SoundDrafts.Review;
import com.vocafolio.practice.SoundDrafts.Reviewed;

import org.springframework.stereotype.Component;

/** Writes short texts to read aloud and listens to the learner's recordings, each checked by a second call. */
@Component
class SoundCoach {

	private static final Duration LISTENING = Duration.ofSeconds(45);

	private final PracticeAi ai;

	SoundCoach(PracticeAi ai) {
		this.ai = ai;
	}

	Material material(Long userId, String model, PracticeState state) {
		Map<String, Object> context = context(state);
		context.put("level", state.level);
		context.put("topic", state.topic);
		return Attempts.twice(context, input -> {
			Material draft = SoundRules.checked(ai.ask(userId, model, "sound_text", SoundPrompts.MATERIAL, input,
					SoundPrompts.MATERIAL_SCHEMA, Material.class));
			Review review = ai.ask(userId, model, "sound_text_review", SoundPrompts.MATERIAL_REVIEW,
					Map.of("context", context, "material", draft), SoundPrompts.REVIEW_SCHEMA, Review.class);
			if (!Boolean.TRUE.equals(review.valid())) {
				throw new Attempts.Unusable(review.issues() == null ? List.of() : review.issues());
			}
			return draft;
		});
	}

	/** @param recording the learner reading {@code reference} aloud, as a WAV file */
	Analysis assess(Long userId, String model, PracticeState state, String reference, byte[] recording) {
		Map<String, Object> context = context(state);
		context.put("reference", reference);
		Reviewed result = Attempts.twice(context, input -> {
			Reviewed first = SoundRules.checked(ai.ask(userId, model, "pronunciation_feedback", SoundPrompts.FEEDBACK,
					input, SoundPrompts.FEEDBACK_SCHEMA, Reviewed.class, LISTENING, recording), reference);
			Map<String, Object> proposed = new LinkedHashMap<>();
			proposed.put("status", first.status());
			proposed.put("summary", first.summary());
			proposed.put("transcript", first.transcript());
			proposed.put("observations", first.observations());
			proposed.put("next_step", first.nextStep());
			Reviewed second = SoundRules.checked(ai.ask(userId, model, "pronunciation_audit",
					SoundPrompts.FEEDBACK_AUDIT, Map.of("context", context, "proposed_feedback", proposed),
					SoundPrompts.AUDIT_SCHEMA, Reviewed.class, LISTENING, recording), reference);
			if (!Boolean.TRUE.equals(second.valid())) {
				throw new Attempts.Unusable();
			}
			return second;
		});
		return new Analysis(result.status(), result.summary(), result.transcript(), result.observations(),
				result.nextStep(), model, "audio", reference, Analysis.POLICY);
	}

	private static Map<String, Object> context(PracticeState state) {
		Map<String, Object> context = new LinkedHashMap<>();
		context.put("target", state.targetLanguage);
		context.put("native", state.nativeLanguage);
		context.put("sound_focus", state.soundFocus);
		context.put("sound_target", state.soundTarget);
		return context;
	}

}
