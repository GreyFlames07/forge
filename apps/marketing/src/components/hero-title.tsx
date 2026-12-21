/** Keep each headline line's transition bounds attached to its visible text. */
export function HeroTitle({
  first,
  second,
}: {
  first: string;
  second?: string;
}) {
  return (
    <h1 className="hero-title">
      <span className="hero-title-first">{first}</span>
      {second && (
        <>
          {" "}
          <span className="hero-title-second">{second}</span>
        </>
      )}
    </h1>
  );
}
// @forge:code
// id: render_commercial_hero_title
// name: Render Commercial Hero Title
// description: Give headline lines independent text-sized transition bounds so centered and left-aligned
//   pages share an outgoing morph without moving incoming text.
// component: component:commercial_site
// verification:
//   required: []
// @forge:end
