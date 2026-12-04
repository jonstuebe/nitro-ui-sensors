package com.margelo.nitro.nitroui.sensors

/** A `SensorEvent` timestamp, nanoseconds since boot, in seconds as iOS reports. */
internal val Long.secondsSinceBoot: Double get() = this / 1_000_000_000.0
