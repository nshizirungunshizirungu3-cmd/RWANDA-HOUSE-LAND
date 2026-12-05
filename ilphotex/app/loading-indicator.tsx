import Image from "next/image";

export default function LoadingIndicator() {
  return (
    <div
      role="status"
      aria-label="Loading"
      className="fixed inset-0 z-[100] flex min-h-screen flex-col items-center justify-center gap-3 bg-white"
    >
      <div className="relative flex size-32 items-center justify-center">
        <div
          aria-hidden="true"
          className="absolute inset-0 animate-spin rounded-full border-4 border-slate-200 border-b-[#facc15] border-l-[#e95c0c] border-r-[#80c813] border-t-[#1768ac] motion-reduce:animate-none"
        />
        <Image
          src="/ils-rwanda-logo.png"
          alt="ILS Rwanda House Land"
          width={1152}
          height={768}
          priority
          className="h-auto w-20 object-contain"
        />
      </div>
      <p className="bg-[linear-gradient(90deg,#1768ac,#80c813,#facc15,#e95c0c)] bg-clip-text text-lg font-bold tracking-wide text-transparent">
        Welcome
      </p>
      <p className="bg-[linear-gradient(90deg,#1768ac,#80c813,#facc15,#e95c0c)] bg-clip-text text-base font-bold tracking-wide text-transparent">
        To
      </p>
      <p className="text-sm font-bold">
        <span className="text-[#1768ac]">Rwanda </span>
        <span className="text-[#258b20]">House </span>
        <span className="text-[#1768ac]">Land</span>
      </p>
      <span className="sr-only">Loading...</span>
    </div>
  );
}
