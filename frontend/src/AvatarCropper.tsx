import { useEffect, useRef, useState, type MutableRefObject, type PointerEvent } from 'react';
import { useAccount } from './account';
import { clampOffset, coverScale, cropRect, cropToBlob, type Offset, type Size } from './cropAvatar';

const frame = 280;

/** 1:1 framing for a portrait. The parent calls `exportRef.current()` to get the cropped JPEG. */
export default function AvatarCropper({ src, exportRef }: {
  src: string;
  exportRef: MutableRefObject<(() => Promise<Blob>) | null>;
}) {
  const token = useAccount(state => state.token);
  const [blob, setBlob] = useState<string>();
  const [size, setSize] = useState<Size>();
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<Offset>({ x: 0, y: 0 });
  const image = useRef<HTMLImageElement>(null);
  const drag = useRef<{ x: number; y: number; origin: Offset } | null>(null);

  useEffect(() => {
    setBlob(undefined);
    setSize(undefined);
    setFailed(false);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    if (!token) return;
    const controller = new AbortController();
    let objectUrl: string | undefined;
    void fetch(src, { headers: { Authorization: 'Bearer ' + token }, signal: controller.signal })
      .then(response => response.ok ? response.blob() : Promise.reject(new Error('load')))
      .then(data => {
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(data);
        setBlob(objectUrl);
      }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src, token]);

  useEffect(() => {
    exportRef.current = size && image.current
      ? () => cropToBlob(image.current!, cropRect(size, frame, zoom, offset))
      : null;
    return () => { exportRef.current = null; };
  }, [exportRef, size, zoom, offset]);

  function move(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current || !size) return;
    setOffset(clampOffset(size, frame, zoom, {
      x: drag.current.origin.x + event.clientX - drag.current.x,
      y: drag.current.origin.y + event.clientY - drag.current.y,
    }));
  }

  function changeZoom(next: number) {
    setZoom(next);
    if (size) setOffset(current => clampOffset(size, frame, next, current));
  }

  const scale = size ? coverScale(size, frame, zoom) : 1;
  return <div className="avatar-cropper">
    <div className="avatar-crop-frame" dir="ltr" style={{ inlineSize: frame, blockSize: frame }}
      onPointerDown={event => {
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, y: event.clientY, origin: offset };
      }}
      onPointerMove={move}
      onPointerUp={() => { drag.current = null; }}
      onPointerCancel={() => { drag.current = null; }}>
      {blob && <img ref={image} src={blob} alt="پیش‌نمایش برش تصویر" draggable={false}
        onLoad={event => setSize({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
        style={size ? {
          width: size.width * scale, height: size.height * scale,
          left: frame / 2 - (size.width * scale) / 2 + offset.x,
          top: frame / 2 - (size.height * scale) / 2 + offset.y,
        } : { visibility: 'hidden' }}/>}
      {!blob && !failed && <span className="avatar-crop-note" role="status">در حال بارگذاری…</span>}
      {failed && <span className="avatar-crop-note" role="alert">بارگذاری تصویر ناموفق بود.</span>}
      <span className="avatar-crop-guide" aria-hidden="true"/>
    </div>
    <label className="avatar-zoom">بزرگ‌نمایی
      <input type="range" min={1} max={3} step={0.05} value={zoom} disabled={!size}
        onChange={event => changeZoom(Number(event.target.value))}/>
    </label>
    <small>برای جابه‌جایی چهره، تصویر را بکشید.</small>
  </div>;
}
