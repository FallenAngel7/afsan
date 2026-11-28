import { ImagePlus, RefreshCw, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useActionDialog } from './ActionDialog';
import AuthImage from './AuthImage';
import { aiError } from './aiLore';
import type { AiProviderId } from './aiProviders';
import {
  artStyles, aspectRatios, chapterArt, type AspectRatio, type ArtStyle, type ChapterImage, type SceneIdea,
} from './chapterArt';
import type { ChapterDetail } from './timeline';

type Step = 1 | 2 | 3;

export default function ChapterArtStudio({ world, chapter, providerId, onCoverChange }: {
  world: string;
  chapter: ChapterDetail;
  providerId?: AiProviderId;
  onCoverChange: (url: string | null) => void;
}) {
  const ask = useActionDialog();
  const [step, setStep] = useState<Step>(1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [ideas, setIdeas] = useState<SceneIdea[]>([]);
  const [customScene, setCustomScene] = useState('');
  const [selectedIdea, setSelectedIdea] = useState<SceneIdea | null>(null);
  const [artStyle, setArtStyle] = useState<ArtStyle>('hand_painted_fantasy');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [prompt, setPrompt] = useState('');
  const [preview, setPreview] = useState<ChapterImage | null>(null);
  const [gallery, setGallery] = useState<ChapterImage[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    void chapterArt.list(world, chapter.id, controller.signal).then(rows => {
      if (!controller.signal.aborted) setGallery(rows);
    }).catch(() => { /* keep empty */ });
    return () => controller.abort();
  }, [world, chapter.id]);

  async function suggest() {
    setBusy(true);
    setMessage('');
    try {
      const rows = await chapterArt.suggestIdeas(world, chapter.id, providerId);
      setIdeas(rows);
      setSelectedIdea(rows[0] ?? null);
      setStep(1);
    } catch (error) {
      setMessage(aiError(error));
    } finally {
      setBusy(false);
    }
  }

  function chooseIdea(idea: SceneIdea | null) {
    setSelectedIdea(idea);
    setCustomScene('');
  }

  async function craft() {
    const scene = customScene.trim() || selectedIdea?.sceneDescription || '';
    const title = customScene.trim() ? 'صحنهٔ سفارشی' : selectedIdea?.title || 'صحنه';
    if (!scene) {
      setMessage('یک ایده را انتخاب کنید یا صحنهٔ سفارشی بنویسید.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const result = await chapterArt.craftPrompt(world, chapter.id, {
        providerId, ideaTitle: title, sceneDescription: scene, artStyle, aspectRatio,
      });
      setPrompt(result.enhancedPrompt);
      setStep(2);
    } catch (error) {
      setMessage(aiError(error));
    } finally {
      setBusy(false);
    }
  }

  async function generate(setAsCover = false) {
    if (prompt.trim().length < 11) {
      setMessage('پرامپت تصویر خیلی کوتاه است.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const row = await chapterArt.generate(world, chapter.id, {
        providerId, prompt: prompt.trim(), artStyle, aspectRatio, setAsCover,
      });
      setPreview(row);
      setGallery(current => [row, ...current.filter(item => item.id !== row.id)]);
      if (row.isCover) onCoverChange(row.imageUrl);
      setStep(3);
    } catch (error) {
      setMessage(aiError(error));
    } finally {
      setBusy(false);
    }
  }

  async function makeCover(image: ChapterImage) {
    setBusy(true);
    setMessage('');
    try {
      const row = await chapterArt.setCover(world, chapter.id, image.id);
      setPreview(row);
      setGallery(current => current.map(item => ({
        ...item, isCover: item.id === row.id,
      })));
      onCoverChange(row.imageUrl);
    } catch (error) {
      setMessage(aiError(error));
    } finally {
      setBusy(false);
    }
  }

  async function remove(image: ChapterImage) {
    if (!await ask({
      title: 'حذف تصویر',
      message: 'این تصویر از گالری فصل حذف می‌شود.',
      actionLabel: 'حذف تصویر',
      destructive: true,
    })) return;
    setBusy(true);
    try {
      await chapterArt.remove(world, chapter.id, image.id);
      setGallery(current => current.filter(item => item.id !== image.id));
      if (preview?.id === image.id) setPreview(null);
      if (image.isCover) onCoverChange(null);
    } catch (error) {
      setMessage(aiError(error));
    } finally {
      setBusy(false);
    }
  }

  return <div className="story-art-studio">
    <header className="story-dock-section-header">
      <h4>تصویرسازی فصل</h4>
    </header>
    <div className="story-art-steps" role="tablist" aria-label="مراحل تصویرسازی">
      <button type="button" role="tab" aria-selected={step === 1} onClick={() => setStep(1)}>۱. ایده‌ها</button>
      <button type="button" role="tab" aria-selected={step === 2} onClick={() => setStep(2)}>۲. سبک و پرامپت</button>
      <button type="button" role="tab" aria-selected={step === 3} onClick={() => setStep(3)}>۳. تولید</button>
    </div>
    {message && <p role="alert">{message}</p>}

    {step === 1 && <section className="story-art-panel">
      <button type="button" className="primary-button" disabled={busy} onClick={() => void suggest()}>
        <Sparkles size={15}/> پیشنهاد ایده از متن فصل
      </button>
      <div className="story-art-ideas">
        {ideas.map(idea => <button key={idea.id} type="button" className="story-art-idea"
          aria-pressed={selectedIdea?.id === idea.id && !customScene.trim()}
          onClick={() => chooseIdea(idea)}>
          <strong dir="auto">{idea.title}</strong>
          <span className="story-art-mood">{idea.mood}</span>
          <p dir="auto">{idea.sceneDescription}</p>
          <small dir="auto">{idea.focalSubject}</small>
        </button>)}
      </div>
      <label>صحنهٔ سفارشی
        <textarea dir="auto" rows={3} maxLength={1200} value={customScene}
          onChange={event => {
            setCustomScene(event.target.value);
            if (event.target.value.trim()) setSelectedIdea(null);
          }}
          placeholder="اگر ایدهٔ خودتان را دارید اینجا بنویسید…"/>
      </label>
      <button type="button" className="secondary-button" disabled={busy} onClick={() => void craft()}>
        ادامه به سبک و پرامپت
      </button>
    </section>}

    {step === 2 && <section className="story-art-panel">
      <fieldset>
        <legend>سبک هنری</legend>
        <div className="story-art-styles">
          {artStyles.map(style => <button key={style.id} type="button" className="story-art-style"
            aria-pressed={artStyle === style.id} onClick={() => setArtStyle(style.id)}>
            <strong>{style.label}</strong>
            <span>{style.blurb}</span>
          </button>)}
        </div>
      </fieldset>
      <fieldset>
        <legend>نسبت تصویر</legend>
        <div className="story-art-aspects">
          {aspectRatios.map(ratio => <button key={ratio.id} type="button"
            aria-pressed={aspectRatio === ratio.id} onClick={() => setAspectRatio(ratio.id)}>
            {ratio.label}
          </button>)}
        </div>
      </fieldset>
      <button type="button" className="secondary-button" disabled={busy} onClick={() => void craft()}>
        ساخت پرامپت پیشرفته
      </button>
      <label>پرامپت انگلیسی
        <textarea dir="ltr" rows={6} maxLength={4000} value={prompt}
          onChange={event => setPrompt(event.target.value)}/>
      </label>
      <button type="button" className="primary-button" disabled={busy || prompt.trim().length < 11}
        onClick={() => void generate(false)}>
        <ImagePlus size={15}/> تولید تصویر
      </button>
    </section>}

    {step === 3 && <section className="story-art-panel">
      {busy && !preview && <div className="story-art-shimmer" aria-busy="true">در حال تولید تصویر…</div>}
      {preview && <figure className="story-art-preview">
        <AuthImage src={preview.imageUrl} alt="پیش‌نمایش تصویر فصل" />
        <figcaption>
          <button type="button" className="primary-button" disabled={busy || preview.isCover}
            onClick={() => void makeCover(preview)}>تنظیم به عنوان کاور فصل</button>
          <button type="button" className="secondary-button" disabled={busy}
            onClick={() => void generate(false)}><RefreshCw size={14}/> تولید مجدد</button>
          <button type="button" className="secondary-button" disabled={busy}
            onClick={() => void generate(true)}>ذخیره و تنظیم کاور</button>
        </figcaption>
      </figure>}
      {!!gallery.length && <div className="story-art-gallery">
        <h5>گالری فصل</h5>
        <ul>
          {gallery.map(image => <li key={image.id}>
            <button type="button" onClick={() => { setPreview(image); }}>
              <AuthImage src={image.imageUrl} alt="" />
              {image.isCover && <span>کاور</span>}
            </button>
            <button type="button" className="icon-button" aria-label="حذف تصویر"
              disabled={busy} onClick={() => void remove(image)}>×</button>
          </li>)}
        </ul>
      </div>}
    </section>}
  </div>;
}
