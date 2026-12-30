// Shows the student their own video. Nothing is recorded or sent anywhere.
const ERRORS = { NotAllowedError: 'camera_blocked', NotFoundError: 'camera_missing', NotReadableError: 'camera_busy' };

export class Camera {
  constructor(onChange) {
    this.onChange = onChange; // Called with { on, stream, error }; error is a key of `messages` in i18n.js
    this.stream = null;
    this.wanted = false;
  }

  async turnOn() {
    if (this.wanted) return;
    this.wanted = true;
    try {
      if (!navigator.mediaDevices) throw new Error('unsupported');
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 } },
        audio: false,
      });
      if (!this.wanted || this.stream) {
        // Switched off while the browser was still asking for permission.
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      this.stream = stream;
      stream.getVideoTracks()[0].addEventListener('ended', () => {
        if (this.stream === stream) this.turnOff('camera_lost');
      });
      this.onChange({ on: true, stream, error: '' });
    } catch (err) {
      if (this.wanted) this.turnOff(ERRORS[err.name] ?? 'camera_failed');
    }
  }

  turnOff(error = '') {
    this.wanted = false;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.onChange({ on: false, stream: null, error });
  }
}
