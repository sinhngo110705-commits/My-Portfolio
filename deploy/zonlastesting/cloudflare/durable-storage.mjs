const chunkBytes = 512 * 1024;

export function createDurableStorage(storage) {
  const { kv } = storage;
  let lastSessionCleanup = 0;
  return {
    listAccounts: () => Array.from(kv.list({ prefix: 'account-id:' }), ([, account]) => account),
    saveAccount: account => storage.transactionSync(() => {
      kv.put('account-id:' + account.id, account);
      kv.put('account-email:' + account.emailLower, account.id);
    }),
    getSession: token => kv.get('session:' + token),
    saveSession: (token, session) => kv.put('session:' + token, session),
    deleteSession: token => kv.delete('session:' + token),
    gcSessions(maxAge) {
      const now = Date.now();
      if (now - lastSessionCleanup < 60 * 60 * 1000) return;
      for (const [key, session] of kv.list({ prefix: 'session:' })) {
        if ((session.expiresAt ?? (Number(session.createdAt) || 0) + maxAge) <= now) kv.delete(key);
      }
      lastSessionCleanup = now;
    },
    listRoomIds: () => Array.from(kv.list({ prefix: 'room:' }), ([key]) => key.slice('room:'.length)),
    getRoom: id => kv.get('room:' + id),
    saveRoom: room => kv.put('room:' + room.id, room),
    deleteRoom: id => kv.delete('room:' + id),
    listUploads: () => [...kv.list({ prefix: 'upload:' })].map(([key, upload]) => [key.slice('upload:'.length), upload]),
    saveUpload: (id, upload) => kv.put('upload:' + id, upload),
    deleteUpload: id => kv.delete('upload:' + id)
  };
}

export function createDurableFiles(storage) {
  const { kv } = storage;
  const fileKey = name => 'file:' + name.replaceAll('/', ':') + ':';

  function deleteKeys(prefix) {
    for (;;) {
      const keys = Array.from(kv.list({ prefix, limit: 16 }), ([key]) => key);
      if (!keys.length) return;
      for (const key of keys) kv.delete(key);
    }
  }

  return {
    read(name) {
      const key = fileKey(name);
      const metadata = kv.get(key);
      if (!metadata) return null;
      const content = new Uint8Array(metadata.size);
      let offset = 0;
      for (let index = 0; index < metadata.chunks; index++) {
        const chunk = kv.get(key + index);
        if (!chunk) throw new Error('Incomplete stored file');
        content.set(chunk, offset);
        offset += chunk.byteLength;
      }
      if (offset !== metadata.size) throw new Error('Incorrect stored file size');
      return content;
    },
    write(name, content) {
      const key = fileKey(name);
      const chunks = Math.ceil(content.byteLength / chunkBytes);
      storage.transactionSync(() => {
        const previous = kv.get(key);
        for (let index = 0; index < chunks; index++) {
          const start = index * chunkBytes;
          kv.put(key + index, Uint8Array.from(content.subarray(start, start + chunkBytes)));
        }
        for (let index = chunks; index < (previous?.chunks || 0); index++) kv.delete(key + index);
        kv.put(key, { size: content.byteLength, chunks });
      });
    },
    remove: name => storage.transactionSync(() => deleteKeys(fileKey(name))),
    deleteTree: name => storage.transactionSync(() => deleteKeys(fileKey(name)))
  };
}
