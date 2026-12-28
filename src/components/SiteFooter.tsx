import { PAGE_HASH } from './SiteNav';

export function SiteFooter() {
  return (
    <footer className="bg-pine-950 text-emerald-50/85">
      <div className="mx-auto flex max-w-6xl flex-wrap items-start justify-between gap-x-12 gap-y-6 px-4 py-10">
        <div className="max-w-md">
          <p className="text-lg font-bold text-white">Smart Energy Meter</p>
          <p className="mt-1">
            A student project for homes in Hyderabad. Bills are estimates from TGSPDCL home rates,
            and payments are a demo.
          </p>
        </div>
        <ul className="flex flex-wrap gap-x-6 gap-y-2 font-semibold text-white">
          <li>
            <a href={PAGE_HASH.pay} className="hover:underline">
              Pay bill
            </a>
          </li>
          <li>
            <a href={PAGE_HASH.real_meter} className="hover:underline">
              Real meter
            </a>
          </li>
          <li>
            <a href={PAGE_HASH.visual_demo} className="hover:underline">
              Simulator
            </a>
          </li>
          <li>
            <a href={PAGE_HASH.dashboard} className="hover:underline">
              Dashboard
            </a>
          </li>
        </ul>
      </div>
    </footer>
  );
}
