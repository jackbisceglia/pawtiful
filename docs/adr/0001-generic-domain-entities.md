# Use Generic Domain Entity Names

We name core entities generically (`User`, `Guest`, `Location`, `Event`, `Visit`) rather than dog-park-specific terms (`Owner`, `Dog`, `Park`), so the baseline data model can extend to other companion/location use cases without schema renames.

## Considered Options

- **Dog-park-specific names (`User`, `Dog`, `Park`, `Visit`)**: More immediately legible for Pawtiful, but locks the database schema and API vocabulary to dogs and parks.

## Consequences

- Future contributors working on a dog-park app will encounter `Guest` (for dogs) and `Location` (for parks); [GLOSSARY.md](../GLOSSARY.md) defines the canonical mapping.
