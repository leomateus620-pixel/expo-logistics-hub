// The meeting keeps the same lock name across tabs and old deployments.
// Never preempt a meeting. Only the assistant listens to the release request.
const captureLock = 'fenasoja-agenda-meeting-capture';
const meetingRequest = 'fenasoja:meeting-request';
const noticeChannel = 'fenasoja-microphone-v1';
type Release = () => void;

function channel() {
  try {
    return new BroadcastChannel(noticeChannel);
  } catch {
    return null;
  }
}
export function onMeetingRequested(stop: () => void) {
  const bus = channel();
  if (bus)
    bus.onmessage = (event) => {
      if (event.data === meetingRequest) stop();
    };
  window.addEventListener(meetingRequest, stop);
  return () => {
    window.removeEventListener(meetingRequest, stop);
    bus?.close();
  };
}
function notifyAssistant() {
  window.dispatchEvent(new Event(meetingRequest));
  const bus = channel();
  bus?.postMessage(meetingRequest);
  bus?.close();
}

async function tryLock(): Promise<Release | null> {
  return new Promise<Release | null>((resolve, reject) => {
    void navigator.locks
      .request(captureLock, { ifAvailable: true }, (lock) => {
        if (!lock) {
          resolve(null);
          return;
        }
        return new Promise<void>((release) => resolve(release));
      })
      .catch(reject);
  });
}
export function supportsExclusiveCapture() {
  return typeof navigator !== 'undefined' && !!navigator.locks?.request;
}
export async function takeMicrophone(owner: 'meeting' | 'assistant'): Promise<Release | null> {
  const meeting = owner === 'meeting';
  if (meeting) notifyAssistant();
  // Preserve legacy meeting recording on browsers without exclusive capture.
  const legacy = meeting ? () => {} : null;
  if (!supportsExclusiveCapture()) return legacy;
  try {
    let result = await tryLock();
    if (meeting && !result) {
      for (const ms of [45, 90, 160]) {
        await new Promise((resolve) => setTimeout(resolve, ms));
        result = await tryLock();
        if (result) break;
      }
    }
    return result;
  } catch {
    return legacy;
  }
}
export async function otherCaptureActive() {
  try {
    const state = await navigator.locks?.query?.();
    return state?.held?.some((lock) => lock.name === captureLock) ?? false;
  } catch {
    return false;
  }
}
