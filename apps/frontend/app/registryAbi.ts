export const REGISTRY_ABI = [
    {
      "type": "function",
      "name": "latestReport",
      "stateMutability": "view",
      "inputs": [],
      "outputs": [
        {
          "type": "tuple",
          "components": [
            { "type": "uint256", "name": "id" },
            { "type": "bytes32", "name": "root" },
            { "type": "string", "name": "cid" },
            { "type": "uint64", "name": "startTs" },
            { "type": "uint64", "name": "endTs" },
            { "type": "uint256", "name": "blockNo" },
            { "type": "uint256", "name": "confirmations" }
          ],
          "name": ""
        }
      ]
    },
    {
      "type": "function",
      "name": "confirmReport",
      "stateMutability": "nonpayable",
      "inputs": [{ "type": "uint256", "name": "reportId" }],
      "outputs": []
    }
  ] as const;
  