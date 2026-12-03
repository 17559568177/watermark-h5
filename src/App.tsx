import { useMemo, useRef, useState } from 'react';
import {
  Button,
  Input,
  Modal,
  Slider,
  Upload,
  Watermark,
  message,
  ColorPicker,
} from 'antd';
import type { Color } from 'antd/es/color-picker';
import type { UploadProps } from 'antd';
import {
  exportWatermarkedImage,
  saveImageOnDevice,
} from './lib/exportWatermark';

type Preview = {
  url: string;
  name: string;
  file: File;
};

const DEFAULT_TEXT = '仅供参考';
const DEFAULT_COLOR = 'rgba(0,0,0,0.18)';

export default function App() {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [content, setContent] = useState(DEFAULT_TEXT);
  const [fontSize, setFontSize] = useState(16);
  const [gap, setGap] = useState(100);
  const [rotate, setRotate] = useState(-22);
  const [color, setColor] = useState(DEFAULT_COLOR);
  const [saving, setSaving] = useState(false);
  const [manualUrl, setManualUrl] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const watermarkProps = useMemo(
    () => ({
      content: content.trim() || ' ',
      rotate,
      gap: [gap, gap] as [number, number],
      font: {
        fontSize,
        color,
      },
    }),
    [content, rotate, gap, fontSize, color],
  );

  const onUpload: UploadProps['beforeUpload'] = (file) => {
    if (!file.type.startsWith('image/')) {
      message.error('请上传图片文件');
      return Upload.LIST_IGNORE;
    }
    if (preview?.url) URL.revokeObjectURL(preview.url);
    const url = URL.createObjectURL(file);
    setPreview({ url, name: file.name, file });
    return false;
  };

  const clear = () => {
    if (preview?.url) URL.revokeObjectURL(preview.url);
    if (manualUrl) URL.revokeObjectURL(manualUrl);
    setPreview(null);
    setManualUrl(null);
  };

  const closeManual = () => {
    if (manualUrl) URL.revokeObjectURL(manualUrl);
    setManualUrl(null);
  };

  const onColorChange = (value: Color) => {
    setColor(value.toRgbString());
  };

  const save = async () => {
    if (!preview || !imgRef.current) {
      message.warning('请先上传图片');
      return;
    }
    setSaving(true);
    try {
      const img = imgRef.current;
      if (!img.complete) {
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('图片加载失败'));
        });
      }
      const blob = await exportWatermarkedImage(img, {
        content: content.trim() || DEFAULT_TEXT,
        rotate,
        gap: [gap, gap],
        fontSize,
        color,
      });
      const base = preview.name.replace(/\.[^.]+$/, '') || 'watermarked';
      const filename = `${base}-wm.jpg`;
      const result = await saveImageOnDevice(blob, filename);
      if (result === 'shared') {
        message.success('已分享，可选存储到相册');
      } else if (result === 'download') {
        message.success('已开始下载');
      } else {
        if (manualUrl) URL.revokeObjectURL(manualUrl);
        setManualUrl(URL.createObjectURL(blob));
        message.info('请长按图片保存到相册');
      }
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return;
      console.error(e);
      message.error('保存失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="app">
      <h1 className="app__title">图片水印</h1>

      <div className="panel">
        <span className="panel__label">水印文字</span>
        <Input
          value={content}
          maxLength={40}
          placeholder="输入水印文字"
          onChange={(e) => setContent(e.target.value)}
          allowClear
        />
      </div>

      <div className="panel">
        <span className="panel__label">字号 {fontSize}</span>
        <Slider min={12} max={48} value={fontSize} onChange={setFontSize} />
        <span className="panel__label">间距 {gap}</span>
        <Slider min={40} max={200} value={gap} onChange={setGap} />
        <span className="panel__label">旋转 {rotate}°</span>
        <Slider min={-45} max={45} value={rotate} onChange={setRotate} />
        <span className="panel__label">颜色</span>
        <ColorPicker value={color} onChange={onColorChange} showText />
      </div>

      <div className="panel">
        <span className="panel__label">预览</span>
        <div className="preview">
          {preview ? (
            <Watermark {...watermarkProps}>
              <img ref={imgRef} src={preview.url} alt="preview" />
            </Watermark>
          ) : (
            <div className="preview__empty">上传照片后在此预览水印</div>
          )}
        </div>
      </div>

      <div className="actions">
        <Upload
          accept="image/*"
          showUploadList={false}
          beforeUpload={onUpload}
          capture={undefined}
        >
          <Button block type="default">
            {preview ? '换一张' : '上传照片'}
          </Button>
        </Upload>
        <Button
          block
          type="primary"
          loading={saving}
          disabled={!preview}
          onClick={save}
        >
          保存带水印图
        </Button>
      </div>

      {preview ? (
        <div style={{ marginTop: 10 }}>
          <Button block type="link" danger onClick={clear}>
            清除图片
          </Button>
        </div>
      ) : null}

      <Modal
        open={!!manualUrl}
        title="长按图片保存"
        footer={null}
        onCancel={closeManual}
        centered
        destroyOnClose
      >
        {manualUrl ? (
          <img
            className="save-manual"
            src={manualUrl}
            alt="长按保存"
          />
        ) : null}
        <p className="save-manual__tip">长按上方图片 → 存储到相册</p>
      </Modal>
    </div>
  );
}
