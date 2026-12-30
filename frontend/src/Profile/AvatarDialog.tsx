import { useEffect, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { ImagePlus } from 'lucide-react'
import { api, client, type Profile } from '../shared/api'
import { Sheet, Toast } from '../shared/UI'
import css from './Profile.module.scss'

async function validatePhoto(file: File, url: string) {
  if (file.size > 5 * 1024 * 1024) throw new Error('Размер изображения превышает 5 МБ')
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const signature = String.fromCharCode(...header)
  const jpeg = header[0] === 255 && header[1] === 216 && header[2] === 255
  const png = signature.startsWith('\x89PNG\r\n\x1a\n')
  const webp = signature.startsWith('RIFF') && signature.slice(8) === 'WEBP'
  if (!jpeg && !png && !webp) throw new Error('Выберите изображение JPEG, PNG или WebP')

  const image = new Image()
  image.src = url
  await image.decode().catch(() => { throw new Error('Не удалось прочитать изображение') })
  if (Math.max(image.naturalWidth, image.naturalHeight) > 4096) {
    throw new Error('Ширина и высота изображения должны быть не больше 4096 пикселей')
  }
}

export function AvatarDialog({close, onUploaded}: {close: () => void; onUploaded: () => void}) {
  const [photo, setPhoto] = useState<{file: File; url: string}>()
  const [error, setError] = useState<Error | null>(null)
  const [checking, setChecking] = useState(false)
  const [dragging, setDragging] = useState(false)
  const selection = useRef(0)
  useEffect(() => () => { selection.current++ }, [])
  useEffect(() => () => {
    if (photo) URL.revokeObjectURL(photo.url)
  }, [photo])

  const upload = useMutation({
    mutationFn: (file: File) => {
      const body = new FormData()
      body.append('file', file)
      return api<Profile>('/users/me/avatar', 'PUT', body)
    },
    onSuccess: async profile => {
      await client.cancelQueries({queryKey: ['profile']})
      client.setQueryData(['profile'], profile)
      onUploaded()
    },
    onError: () => {
      setPhoto(undefined)
      setError(new Error('Попробуйте ещё раз'))
    },
  })

  async function select(files: FileList) {
    if (upload.isPending || !files.length) return
    const current = ++selection.current
    upload.reset()
    setPhoto(undefined)
    setChecking(false)
    setError(null)
    if (files.length > 1) {
      setError(new Error('Выберите одно фото'))
      return
    }
    const file = files[0]
    const url = URL.createObjectURL(file)
    setChecking(true)
    try {
      await validatePhoto(file, url)
      if (current === selection.current) {
        setPhoto({file, url})
        return
      }
    } catch (reason) {
      if (current === selection.current) setError(reason instanceof Error ? reason : new Error('Ошибка чтения файла'))
    } finally {
      if (current === selection.current) setChecking(false)
    }
    URL.revokeObjectURL(url)
  }

  return <Sheet title="Загрузить фото" close={close} busy={upload.isPending}>
    <label className={css.drop} data-dragging={dragging}
      onDragOver={event => { event.preventDefault(); setDragging(true) }}
      onDragLeave={() => setDragging(false)}
      onDrop={event => {
        event.preventDefault()
        setDragging(false)
        select(event.dataTransfer.files)
      }}>
      {photo ? <img src={photo.url} alt="Предпросмотр фото" /> : <ImagePlus size={36} />}
      <strong>{photo ? 'Выбрать другое фото' : 'Перетащите фото сюда или выберите файл'}</strong>
      <small>JPEG, PNG, WebP · до 5 МБ · до 4096 × 4096</small>
      <input type="file" accept="image/jpeg,image/png,image/webp" disabled={upload.isPending}
        onChange={event => {
          if (event.target.files) select(event.target.files)
          event.target.value = ''
        }} />
    </label>
    {checking && <p role="status">Проверяем фото…</p>}
    {error && <Toast error text={error.message} close={() => setError(null)} />}
    <div className="row">
      <button disabled={upload.isPending} onClick={close}>Отменить</button>
      <button className="primary" disabled={!photo || upload.isPending}
        onClick={() => photo && upload.mutate(photo.file)}>
        {upload.isPending ? 'Загрузка…' : 'Применить'}
      </button>
    </div>
  </Sheet>
}
