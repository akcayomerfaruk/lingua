package com.vocafolio.common;

import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.locks.ReentrantLock;
import java.util.function.Supplier;

/**
 * Lets only one thread at a time do the work of a name, so that a double click does not pay for the
 * same AI answer twice. It works within this server only; nothing may rely on it to be correct.
 */
public final class OneAtATime {

	private static final class Turn {

		private final ReentrantLock lock = new ReentrantLock();

		private int waiting;

	}

	private final Map<Object, Turn> turns = new HashMap<>();

	public <T> T run(Object name, Supplier<T> work) {
		Turn turn;
		synchronized (turns) {
			turn = turns.computeIfAbsent(name, key -> new Turn());
			turn.waiting++;
		}
		turn.lock.lock();
		try {
			return work.get();
		}
		finally {
			turn.lock.unlock();
			synchronized (turns) {
				if (--turn.waiting == 0) {
					turns.remove(name);
				}
			}
		}
	}

}
