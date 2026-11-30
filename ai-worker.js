
importScripts("ai.js");

self.onmessage = function (event) {
  const { board, color, options, requestId } = event.data;

  try {
    const move = self.TransitusAI.chooseMove(
      board,
      color,
      options
    );

    self.postMessage({
      requestId,
      move
    });
  } catch (error) {
    self.postMessage({
      requestId,
      error: error.message
    });
  }
};
