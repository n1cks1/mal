export function trimDisplayName(value: string) {
  return value.replace(/^\p{White_Space}+|\p{White_Space}+$/gu, '')
}

export function validateDisplayName(value: string) {
  const name = trimDisplayName(value)
  const length = Array.from(name).length
  if (length < 3 || length > 50) throw new Error('Имя должно содержать от 3 до 50 символов')
  if (/\p{Cc}/u.test(name)) throw new Error('Имя не должно содержать управляющие символы')
  return name
}
