// Build-time source for the offline React demo.
package main

import (
	"driftlab/internal/lab"
	"encoding/json"
	"os"
)

func main() {
	if err := json.NewEncoder(os.Stdout).Encode(lab.Example()); err != nil {
		panic(err)
	}
}
