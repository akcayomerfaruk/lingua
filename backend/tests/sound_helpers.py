import io
import math
import struct
import wave


def recording(seconds=1, silent=False):
    buffer=io.BytesIO()
    pcm=b''.join(struct.pack('<h',0 if silent else int(8000*math.sin(2*math.pi*220*i/24000))) for i in range(int(24000*seconds)))
    with wave.open(buffer,'wb') as wav:
        wav.setnchannels(1); wav.setsampwidth(2); wav.setframerate(24000); wav.writeframes(pcm)
    return buffer.getvalue()
