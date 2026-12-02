const express = require("express");
const router = express.Router();
const services = require("./services.js");

router.post("/login", services.login);
router.post("/changePassword", services.changePassword);
router.post("/verifyAccess", services.verifyAccess);

router.get("/users", services.listUsers);
router.post("/users", services.createUser);
router.put("/users/:username", services.updateUser);
router.delete("/users/:username", services.deleteUser);

router.post("/save", services.save);
router.get("/get", services.get);
router.get("/getSettings", services.getSettings);
router.get("/getRootSettings", services.getRootSettings);
router.post("/updateSettings", services.updateSettings);
router.get("/getVisitors", services.getVisitors);
router.post("/userLeaved", services.userLeaved);

module.exports = router;
