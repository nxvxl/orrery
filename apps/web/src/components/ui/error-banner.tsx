export function errorBanner(message: string) {
  return (
    <div
      role="alert"
      className="rounded-[0.375rem] border border-danger-600/25 bg-danger-50 px-3.5 py-2.5 text-xs font-semibold leading-5 text-danger-700"
    >
      {message}
    </div>
  )
}
