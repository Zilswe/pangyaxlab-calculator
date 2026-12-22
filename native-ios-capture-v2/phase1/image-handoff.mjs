// Contract experiment only. The future host passes structured native arguments.
export function createImageHandoff(input) {
  let generation = 0;
  return async function receive({base64, mime = 'image/png'}) {
    if (mime !== 'image/png' || typeof base64 !== 'string') throw Error('PNG_REQUIRED');
    const token = ++generation;
    const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
    if (![137,80,78,71,13,10,26,10].every((v,i) => bytes[i] === v)) throw Error('INVALID_PNG');
    const file = new File([bytes], 'native-capture.png', {type: mime});
    const image = new Image();
    const url = URL.createObjectURL(file);
    try {
      image.src = url;
      await image.decode();
      if (token !== generation) return {status: 'superseded'};
      const transfer = new DataTransfer();
      transfer.items.add(file);
      input.files = transfer.files;
      input.dispatchEvent(new Event('change', {bubbles: true}));
      return {status: 'delivered', width: image.naturalWidth, height: image.naturalHeight};
    } finally { URL.revokeObjectURL(url); }
  };
}
