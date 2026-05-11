import { NavLink } from 'react-router';

export function SidebarNavView() {
  return (
    <nav className="sidebar-nav">
      <div className="sidebar-nav__logo">
        <span className="sidebar-nav__wordmark">M</span>
      </div>

      <ul className="sidebar-nav__links">
        <li>
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `sidebar-nav__link${isActive ? ' sidebar-nav__link--active' : ''}`
            }
          >
            <svg
              className="sidebar-nav__icon"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z" />
            </svg>
            <span className="sidebar-nav__link-label">Home</span>
          </NavLink>
        </li>
      </ul>
    </nav>
  );
}
