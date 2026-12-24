const listeners = new Set();
let activeCount = 0;

const emit = () => {
  const isLoading = activeCount > 0;
  listeners.forEach((listener) => listener(isLoading));
};

export const networkProgress = {
  start() {
    activeCount += 1;
    emit();
  },
  done() {
    activeCount = Math.max(0, activeCount - 1);
    emit();
  },
  subscribe(listener) {
    listeners.add(listener);
    listener(activeCount > 0);
    return () => listeners.delete(listener);
  },
};
