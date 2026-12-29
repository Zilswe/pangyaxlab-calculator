function openImage(source, timeout) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const finish = (error) => {
      clearTimeout(timer);
      image.onload = image.onerror = null;
      if (error) {
        image.removeAttribute('src');
        reject(error);
      } else resolve(image);
    };
    const timer = setTimeout(() => finish(new Error('IMAGE_TIMEOUT')), timeout);
    image.onload = () => finish(image.naturalWidth && image.naturalHeight ? null : new Error('IMAGE_DIMENSIONS'));
    image.onerror = () => finish(new Error('IMAGE_DECODE'));
    image.src = source;
  });
}

function readFile(file, timeout) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    const timer = setTimeout(() => reader.abort(), timeout);
    reader.onloadend = () => {
      clearTimeout(timer);
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error(reader.error?.name === 'AbortError' ? 'FILE_TIMEOUT' : 'FILE_READ'));
    };
    reader.readAsDataURL(file);
  });
}

export async function loadScreenshot(file, present, timeout = 5000) {
  if (!file.size) throw new Error('EMPTY_FILE');
  let blobError;
  try {
    const url = URL.createObjectURL(file);
    try {
      const image = await openImage(url, timeout);
      present(image);
      return { image, dispose: () => URL.revokeObjectURL(url) };
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
  } catch (error) {
    blobError = error;
    if (error.message === 'STALE') throw error;
  }
  try {
    const image = await openImage(await readFile(file, timeout), timeout);
    present(image);
    return { image, dispose() {} };
  } catch (error) {
    // Keep the useful rendering or timeout error when the fallback also cannot display the file.
    if (error.message === 'IMAGE_DECODE' && /^(CANVAS_|IMAGE_TIMEOUT)/.test(blobError.message)) throw blobError;
    throw error;
  }
}
