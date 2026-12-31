/**
 * A server action rejects when the visitor is offline, or when a deploy has replaced it while the page was open. Unhandled,
 * that swaps the whole page for the error screen and the text is lost. This turns it into an ordinary form error.
 * On the server the action stays as it is, so that a form without JavaScript still posts to it.
 */
export function safeAction<State>(action: (previous: State, formData: FormData) => Promise<State>, onFailure: (formData: FormData) => State) {
  if (typeof window === "undefined") return action;
  return async (previous: State, formData: FormData) => {
    try {
      return await action(previous, formData);
    } catch {
      return onFailure(formData);
    }
  };
}
