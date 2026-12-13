import { render } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

/** Shows the current path so tests can assert on redirects. */
export const LocationProbe = () => {
	const location = useLocation();
	return <div data-testid="location">{location.pathname}</div>;
};

/** Renders `element` at `path` inside a router, with a catch-all that reports redirects. */
export const renderAt = (element, { path = "/", route = path } = {}) =>
	render(
		<MemoryRouter initialEntries={[path]}>
			<Routes>
				<Route path={route} element={element} />
				<Route path="*" element={<LocationProbe />} />
			</Routes>
		</MemoryRouter>
	);
